CREATE TABLE IF NOT EXISTS flights_clean (
 flight_date date NOT NULL,
 month smallint NOT NULL CHECK (month = extract(month from flight_date)),
 day_of_week smallint NOT NULL CHECK (day_of_week = extract(isodow from flight_date)),
 scheduled_departure varchar(5) NOT NULL CHECK (scheduled_departure ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
 airline varchar(2) NOT NULL CHECK (airline ~ '^[A-Z0-9]{2}$'),
 origin_airport varchar(3) NOT NULL CHECK (origin_airport ~ '^[A-Z]{3}$'),
 destination_airport varchar(3) NOT NULL CHECK (destination_airport ~ '^[A-Z]{3}$'),
 distance integer NOT NULL CHECK (distance > 0),
 dep_del15 smallint NOT NULL CHECK (dep_del15 IN (0,1)),
 flight_number integer NOT NULL CHECK (flight_number > 0),
 PRIMARY KEY (flight_date, airline, flight_number, origin_airport, destination_airport, scheduled_departure)
);
CREATE INDEX IF NOT EXISTS flights_month_idx ON flights_clean(month);
LOCK TABLE flights_clean IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE stage (LIKE flights_clean INCLUDING CONSTRAINTS) ON COMMIT DROP;
