CREATE TABLE teams (
 id int primary key, team text unique not null,
 track text not null, project text not null, desk text unique not null
);
CREATE TABLE students (
 student_id text primary key, full_name text unique not null, email text unique not null,
 team_id int not null references teams ON DELETE CASCADE, member_role text not null, checked_in boolean not null
);
INSERT INTO teams
SELECT n,team,(ARRAY['Climate','Mobility','Health','Education','Civic tech','Inclusion'])[(n-1)%6+1],
 project,chr(65+(n-1)/7)||lpad(((n-1)%7+1)::text,2,'0')
FROM (VALUES
 (1,'Tidepool','Coastal flood alerts'),(2,'Loopline','Accessible bus routes'),(3,'Canopy','Urban shade map'),
 (4,'Paper Kite','Peer tutoring exchange'),(5,'Blue Tile','Public repair reports'),(6,'Echo Lane','Live lecture captions'),
 (7,'Saltwind','Offshore wind forecasts'),(8,'Waymark','Bike parking finder'),(9,'Daybreak','Sleep journal'),
 (10,'Inkstone','Research note search'),(11,'Common Ground','Community garden map'),(12,'Clearvoice','Plain language reader'),
 (13,'Lichen','Campus air sensors'),(14,'Night Ferry','Late ferry planner'),(15,'Juniper','Appointment reminders'),
 (16,'Prismatics','Physics simulations'),(17,'Cornerstone','Council meeting summaries'),(18,'Taplight','Tactile navigation'),
 (19,'Rainbox','Rainwater reuse monitor'),(20,'Crosswalk','Safer school crossings'),(21,'Bluebell','Care shift planner'),
 (22,'Sundial','Study group scheduler'),(23,'Mosaic Lab','Local culture archive'),(24,'Alto Sign','Sign language practice'),
 (25,'Riverglass','Estuary litter survey'),(26,'Trailhead','Walking route planner'),(27,'Quiet Hour','Campus noise map'),
 (28,'Sky Atlas','Night sky lessons'),(29,'Open Bench','Public seating directory'),(30,'Wide Door','Step-free venue guide'),
 (31,'Suncrate','Solar yield tracker'),(32,'Transit Fox','Rail delay alerts'),(33,'Courtyard','Outdoor exercise groups'),
 (34,'Storyloom','Reading club toolkit'),(35,'Lantern Lab','Street light survey'),(36,'Handrail','Accessible campus map'),
 (37,'Seabird','Marine habitat tracker'),(38,'Hilltop','E-bike charging map'),(39,'Pulse Garden','Wellbeing check-ins'),
 (40,'Copperfield','Electronics lessons'),(41,'Cedar Park','Neighbourhood skill exchange'),(42,'Bright Path','Colour contrast tools')
) t(n,team,project);

-- Four members per team, plus one more on the first eighteen.
WITH seats AS (
 SELECT id,seat,row_number() OVER (ORDER BY id,seat)::int AS i FROM teams
 CROSS JOIN LATERAL generate_series(1,CASE WHEN id<=18 THEN 5 ELSE 4 END) seat
), people AS (
 SELECT *, (ARRAY['Leonor','Mateo','Yara','Tomás','Amara','Tiago','Maya','Luca','Sofia','Omar','Camila','Hugo','Diana','Rui','Eva','Amir','Lara','Paulo','Sara','Felix','Isabel','Noah','Ana','Yuki','Marta','Bruno','Elena','Nuno','Alba','Idris','Lina'])[(i-1)%31+1]
 ||' '||(ARRAY['Vale','Matos','Freire','Marin','Campos','Brito','Pires','Alves','Khan','Neves','Ramos','Pinto','Batista','Rocha','Dias','Paz','Mendes','Cruz','Nobre','Lopes','Maia','Sousa','Tavares','Lin','Teixeira','Garcia','Reis','Borges','Kim','Lima','Miranda','Moura','Singh','Costa','Santos','Reed','Silva'])[((i-1)*11)%37+1] AS person
 FROM seats
)
INSERT INTO students
SELECT 'SIM-26-'||lpad(i::text,4,'0'),person,
 translate(lower(replace(person,' ','.')),'áãéíóú','aaeiou')||'@students.forma.example',
 id,(ARRAY['Captain','Engineer','Designer','Researcher','Analyst'])[seat],i%4<>0 AND i%13<>0 FROM people;

CREATE VIEW team_directory AS
 SELECT t.team,t.desk,t.track,t.project,s.full_name,s.member_role,s.checked_in
 FROM students s JOIN teams t ON t.id=s.team_id;
CREATE VIEW enrolments AS
 SELECT d.*,s.student_id,s.email FROM team_directory d JOIN students s USING(full_name);
GRANT SELECT ON team_directory TO event_staff;
GRANT SELECT ON enrolments TO event_registry;
