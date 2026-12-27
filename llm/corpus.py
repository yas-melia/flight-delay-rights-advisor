"""PDF -> chunk dengan metadata: per pasal/ayat, per heading, atau per maskapai."""

import hashlib
import json
import re
from dataclasses import dataclass
from pathlib import Path

import pdfplumber

CORPUS_DIR = Path(__file__).parent / "corpus"
SPACE_RATIO = 0.12
REPORT_CHUNK_CHARS = 900

ARTICLE = re.compile(r"^Article (\d+)$")
RECITAL = re.compile(r"^\((\d+)\)\s+(?=[A-Z])")
FOOTNOTE = re.compile(r"^\(\s*\)")
PROMISE = re.compile(r"^(\w+) (Yes|No)$")
PAGE_FOOTER = re.compile(r"^(AV\d+\s+)?\d{1,2}$")
PARAGRAPH = re.compile(r"^(\d+)\.\s+(?=[A-Z])")
DEFINITION = re.compile(r"^\(([a-z])\)\s+")


# Kata sehari-hari untuk bagian yang hanya merujuk pasal lain atau memakai istilah hukum.
# Hanya memengaruhi pencarian; teks yang dikutip tetap asli.
SEARCH_HINTS = {
    "Article 6(1) - Delay": "How many hours of flight delay give a right to meals, hotel, phone "
    "calls, or reimbursement when the passenger no longer wants to travel: thresholds by distance.",
    "Recital 14": "Bad weather, snow storm, strike or security risk as extraordinary "
    "circumstances.",
}


@dataclass(frozen=True)
class Chunk:
    id: str
    text: str
    title: str
    section: str
    url: str
    kind: str = "regulation"

    @property
    def embedding_text(self) -> str:
        hint = SEARCH_HINTS.get(self.section, "")
        return f"{self.section}\n{hint}\n{self.text}" if hint else f"{self.section}\n{self.text}"


def load_manifest() -> list[dict]:
    return json.loads((CORPUS_DIR / "manifest.json").read_text(encoding="utf-8"))


def read_lines(path: Path) -> list[tuple[int, str]]:
    """Baca kolom kiri lalu kanan. Urutan bawaan PDF mencampur pasal antar kolom."""
    lines = []
    with pdfplumber.open(path) as pdf:
        for number, page in enumerate(pdf.pages, 1):
            # Superskrip rujukan catatan kaki dibuang; sisanya menjadi "()".
            body = page.filter(lambda o: o["object_type"] != "char" or o["size"] > 6)
            header = body.search(r"Official\s*Journal|Text\s*with\s*EEA\s*relevance")
            top = header[-1]["bottom"] + 1 if header else 0
            closing = body.search(r"This\s*Regulation\s*shall\s*be\s*binding")
            bottom = closing[0]["top"] - 1 if closing else page.height
            middle = page.width / 2
            for left, right in ((0, middle), (middle, page.width)):
                column = body.crop((left, top, right, bottom))
                text = column.extract_text(x_tolerance_ratio=SPACE_RATIO) or ""
                for line in text.splitlines():
                    if FOOTNOTE.match(line):
                        break  # catatan kaki selalu di dasar kolom
                    if line.strip():
                        lines.append((number, line.strip()))
    return lines


def join_lines(lines: list[str]) -> str:
    text = "\n".join(lines)
    text = re.sub(r"(?<=[a-z])-\n(?=[a-z])", "", text)
    text = re.sub(r"\s*\(\s*\)", "", text)
    return re.sub(r"\s+", " ", text).strip()


def regulation_chunks(document: dict, path: Path) -> list[Chunk]:
    chunks: list[Chunk] = []
    section, page, buffer = None, 1, []
    article = heading = None
    paragraph = 0
    started = expect_heading = False

    def flush():
        text = join_lines(buffer)
        if section and text and text != "For the purposes of this Regulation:":
            chunks.append(
                Chunk(
                    id=f"{document['id']}:{section}",
                    text=text,
                    title=document["title"],
                    section=section,
                    url=f"{document['url']}#page={page}",
                )
            )
        buffer.clear()

    for number, line in read_lines(path):
        if line == "Whereas:":
            started = True
            continue
        if not started:
            continue
        if line.startswith("HAVE ADOPTED"):
            flush()
            section = None
            continue
        if match := ARTICLE.match(line):
            flush()
            article, section, expect_heading, paragraph = match[1], None, True, 0
            continue
        if expect_heading:
            heading, expect_heading = line, False
            section, page = f"Article {article} - {heading}", number
            continue
        if article is None:
            if match := RECITAL.match(line):
                flush()
                section, page = f"Recital {match[1]}", number
                line = line[match.end() :]
        elif (match := PARAGRAPH.match(line)) and int(match[1]) == paragraph + 1:
            # Nomor harus berurutan, agar "paragraphs 1 and / 2. Where" tidak terpotong.
            flush()
            paragraph += 1
            section, page = f"Article {article}({match[1]}) - {heading}", number
            line = line[match.end() :]
        elif article == "2" and (match := DEFINITION.match(line)):
            flush()
            section, page = f"Article 2({match[1]}) - {heading}", number
            line = line[match.end() :]
        buffer.append(line)
    flush()
    return chunks


def report_chunks(document: dict, path: Path) -> list[Chunk]:
    """Pecah laporan per heading (tebal atau lebih besar), lalu per ~900 karakter."""
    chunks: list[Chunk] = []
    parts: dict[str, int] = {}
    heading, buffer, page = "", [], 1
    in_heading = False

    def flush():
        # Dokumen ini tidak memenggal kata, jadi tanda hubung di ujung baris memang asli.
        text = re.sub(r"\s+", " ", re.sub(r"-\n", "-", "\n".join(buffer))).strip()
        buffer.clear()
        if len(text) < 40:
            return
        parts[heading] = parts.get(heading, 0) + 1
        section = heading if parts[heading] == 1 else f"{heading} (part {parts[heading]})"
        chunks.append(
            Chunk(
                id=f"{document['id']}:{section}",
                text=text,
                title=document["title"],
                section=section,
                url=f"{document['url']}#page={page}",
                kind="report",
            )
        )

    first, last = document["pages"]
    smallest = document["min_font_size"]  # di bawahnya: catatan kaki, sidebar, label grafik
    with pdfplumber.open(path) as pdf:
        for number in range(first, last + 1):
            body = pdf.pages[number - 1].filter(
                lambda o: o["object_type"] != "char" or o["size"] >= smallest
            )
            for line in body.extract_text_lines(return_chars=True):
                text = line["text"].strip()
                letters = [c for c in line["chars"] if c["text"].strip()]
                if not letters or PAGE_FOOTER.match(text):
                    continue
                bold = sum("bold" in c["fontname"].lower() for c in letters) / len(letters)
                if bold > 0.85 or letters[0]["size"] > smallest + 3:
                    if not in_heading:
                        flush()
                        heading = ""
                    heading = f"{heading} {text.lstrip('• ')}".strip()
                    in_heading = True
                    continue
                in_heading = False
                if not buffer:
                    page = number
                buffer.append(text)
                if sum(map(len, buffer)) >= REPORT_CHUNK_CHARS and text.endswith((".", "”")):
                    flush()
    flush()
    return chunks


def web_page_chunks(document: dict, path: Path) -> list[Chunk]:
    """Halaman transportation.gov hasil cetak: per heading, tabel ya/tidak per maskapai."""
    sections: dict[str, list[str]] = {}
    promises: dict[tuple[str, str], dict[str, list[str]]] = {}
    heading, service = "", ""
    started = in_heading = after_table = False
    with pdfplumber.open(path) as pdf:
        lines = [
            line
            for page in pdf.pages
            for line in page.extract_text_lines(return_chars=True)
            if line["chars"][0]["size"] > 8.5  # header dan footer cetak
        ]
    for line in lines:
        text = line["text"].strip().replace("\u02bc", "'")
        size = line["chars"][0]["size"]
        letters = [c for c in line["chars"] if c["text"].strip()]
        bold = sum("bold" in c["fontname"].lower() for c in letters) > 0.85 * len(letters)
        if not started:
            started = text == document["page_heading"]
            continue
        if text.startswith("Last updated:"):
            break
        if text == "Back to top" or not letters:
            continue
        if size < 13:  # tabel dashboard: baris layanan, lalu "Maskapai Yes/No"
            in_heading, after_table = False, True
            answer = PROMISE.match(text)
            if answer and bold:
                event = heading.split()[-1].lower()  # "... Controllable Delays"
                kept = promises.setdefault((answer[1], event), {"Yes": [], "No": []})
                kept[answer[2]].append(service)
            elif bold:
                service = text
            continue
        if bold:
            heading = f"{heading} {text}" if in_heading else text
            in_heading, after_table = True, False
            continue
        if after_table:
            heading, after_table = "What the commitments cover and refunds", False
        in_heading = False
        sections.setdefault(heading or document["page_heading"], []).append(text)

    def chunk(section: str, text: str) -> Chunk:
        return Chunk(
            id=f"{document['id']}:{section}",
            text=text,
            title=document["title"],
            section=section,
            url=document["url"],
            kind="us_rights",
        )

    chunks = []
    for section, body in sections.items():
        if section in document["skip_headings"]:
            continue
        parts, buffer = [], []
        for text in body:
            buffer.append(text)
            if sum(map(len, buffer)) >= REPORT_CHUNK_CHARS and text.endswith((".", "?")):
                parts.append(" ".join(buffer))
                buffer = []
        if buffer:
            parts.append(" ".join(buffer))
        for number, text in enumerate(parts, 1):
            chunks.append(chunk(section if number == 1 else f"{section} (part {number})", text))
    for (airline, event), kept in promises.items():
        text = f"When the airline itself causes {event} (controllable), {airline} commits to: "
        text += "; ".join(kept["Yes"]) + "."
        if kept["No"]:
            text += f" {airline} does not commit to: " + "; ".join(kept["No"]) + "."
        chunks.append(chunk(f"{airline} commitments for controllable {event}", text))
    return chunks


BUILDERS = {"regulation": regulation_chunks, "report": report_chunks, "us_rights": web_page_chunks}


def build_chunks(document: dict) -> list[Chunk]:
    path = CORPUS_DIR / document["file"]
    if hashlib.sha256(path.read_bytes()).hexdigest() != document["sha256"]:
        raise ValueError(f"Checksum {path.name} tidak cocok dengan manifest.json")
    return BUILDERS[document["kind"]](document, path)


def load_chunks() -> list[Chunk]:
    return [chunk for document in load_manifest() for chunk in build_chunks(document)]
