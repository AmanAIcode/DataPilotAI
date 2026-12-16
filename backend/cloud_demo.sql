-- Run as demo database owner, NOT application reader. Synthetic data only.
CREATE TABLE IF NOT EXISTS departments(department_id integer PRIMARY KEY,department_name text UNIQUE NOT NULL,location text,budget numeric);
CREATE TABLE IF NOT EXISTS employees(employee_id integer PRIMARY KEY,name text,department text REFERENCES departments(department_name),salary numeric,joining_date date);
CREATE TABLE IF NOT EXISTS projects(project_id integer PRIMARY KEY,project_name text,department_id integer REFERENCES departments(department_id),budget numeric,start_date date,status text);
INSERT INTO departments VALUES (1,'IT','Bengaluru',500000),(2,'HR','Delhi',200000),(3,'Sales','Mumbai',350000) ON CONFLICT DO NOTHING;
INSERT INTO employees SELECT i,'Employee '||i,(ARRAY['IT','HR','Sales'])[1+(i%3)],35000+i*250,DATE '2023-01-01'+i FROM generate_series(1,120) i ON CONFLICT DO NOTHING;
INSERT INTO projects SELECT i,'Project '||i,1+(i%3),50000+i*5000,DATE '2024-01-01'+i*7,(ARRAY['Active','Completed','Planned'])[1+(i%3)] FROM generate_series(1,24) i ON CONFLICT DO NOTHING;
