BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE districts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text UNIQUE NOT NULL CHECK(length(name) BETWEEN 2 AND 120));
CREATE TABLE users(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email text UNIQUE NOT NULL,password_hash text NOT NULL,name text NOT NULL,
 role text NOT NULL DEFAULT 'learner' CHECK(role IN ('admin','dpg','dp','trainer','learner')),
 district_id uuid REFERENCES districts,level text NOT NULL DEFAULT 'RAS' CHECK(level IN ('RAS','professionnel')),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','suspended','deleted')),
 email_verified boolean NOT NULL DEFAULT false,mfa_enabled boolean NOT NULL DEFAULT false,mfa_secret text,
 created_at timestamptz NOT NULL DEFAULT now(),CHECK(NOT mfa_enabled OR mfa_secret IS NOT NULL));
CREATE TABLE user_consents(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES users,legal_version text NOT NULL,accepted_at timestamptz NOT NULL);
CREATE TABLE email_codes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES users,purpose text NOT NULL CHECK(purpose IN ('email','professional')),code_hash text NOT NULL,expires_at timestamptz NOT NULL,attempts integer NOT NULL DEFAULT 0,used_at timestamptz,created_at timestamptz DEFAULT now());
CREATE TABLE recovery_codes(user_id uuid NOT NULL REFERENCES users,code_hash text PRIMARY KEY);
CREATE TABLE password_resets(user_id uuid NOT NULL REFERENCES users,token_hash text UNIQUE NOT NULL,expires_at timestamptz NOT NULL);
CREATE TABLE registration_drafts(user_id uuid PRIMARY KEY REFERENCES users,step integer NOT NULL DEFAULT 1 CHECK(step BETWEEN 1 AND 7),data jsonb NOT NULL DEFAULT '{}',updated_at timestamptz DEFAULT now());
CREATE TABLE files(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES users,object_key text UNIQUE NOT NULL,mime text NOT NULL,size integer NOT NULL,status text NOT NULL DEFAULT 'quarantine' CHECK(status IN ('quarantine','clean','rejected')),created_at timestamptz DEFAULT now());
CREATE TABLE professional_reviews(user_id uuid PRIMARY KEY REFERENCES users,file_id uuid NOT NULL REFERENCES files,status text NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','approved','active','rejected')),reviewer_id uuid REFERENCES users,reviewed_at timestamptz);
CREATE TABLE formations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),district_id uuid NOT NULL REFERENCES districts,title text NOT NULL CHECK(length(title) BETWEEN 2 AND 180),description text NOT NULL DEFAULT '',level text NOT NULL CHECK(level IN ('RAS','professionnel')),price numeric(12,2) NOT NULL CHECK(price>=0),currency text NOT NULL CHECK(currency IN ('CDF','USD')),published boolean NOT NULL DEFAULT false,syllabus_id uuid REFERENCES files,created_at timestamptz DEFAULT now());
CREATE TABLE modules(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),formation_id uuid NOT NULL REFERENCES formations,title text NOT NULL,trainer_id uuid NOT NULL REFERENCES users,starts_at timestamptz NOT NULL);
CREATE TABLE enrollments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),formation_id uuid NOT NULL REFERENCES formations,user_id uuid NOT NULL REFERENCES users,status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','cancelled')),badge_hash text UNIQUE,badge_secret text,created_at timestamptz DEFAULT now(),UNIQUE(formation_id,user_id));
CREATE TABLE payments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),enrollment_id uuid NOT NULL REFERENCES enrollments,user_id uuid NOT NULL REFERENCES users,reference_hash text UNIQUE NOT NULL,amount numeric(12,2) NOT NULL CHECK(amount>=0),currency text NOT NULL CHECK(currency IN ('CDF','USD')),status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','validated','rejected')),validated_by uuid REFERENCES users,validated_at timestamptz,created_at timestamptz DEFAULT now());
CREATE UNIQUE INDEX one_pending_payment ON payments(enrollment_id) WHERE status IN ('pending','validated');
CREATE TABLE attendance(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),module_id uuid NOT NULL REFERENCES modules,user_id uuid NOT NULL REFERENCES users,scanned_by uuid NOT NULL REFERENCES users,scanned_at timestamptz DEFAULT now(),UNIQUE(module_id,user_id));
CREATE TABLE reports(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),district_id uuid NOT NULL REFERENCES districts,title text NOT NULL,body text NOT NULL,status text NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','validated')),validated_by uuid REFERENCES users,created_at timestamptz DEFAULT now());
CREATE TABLE deletion_requests(user_id uuid PRIMARY KEY REFERENCES users,requested_at timestamptz DEFAULT now(),status text NOT NULL DEFAULT 'pending');
CREATE TABLE audit_log(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,actor_id uuid,actor_role text,table_name text NOT NULL,action text NOT NULL,record_id text,before_data jsonb,after_data jsonb,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX formations_district ON formations(district_id);
CREATE INDEX enrollments_user ON enrollments(user_id);
CREATE INDEX payments_enrollment ON payments(enrollment_id);
CREATE INDEX modules_trainer ON modules(trainer_id);
CREATE INDEX audit_created ON audit_log(created_at);
CREATE FUNCTION app_uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('app.user_id',true),'')::uuid $$;
CREATE FUNCTION app_district() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('app.district_id',true),'')::uuid $$;
CREATE FUNCTION app_role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT coalesce(current_setting('app.role',true),'') $$;
CREATE FUNCTION formation_read(d uuid,p boolean,l text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT app_role() IN ('admin','dpg') OR (app_role()='dp') OR (app_role()='learner' AND p AND l=(SELECT level FROM users WHERE id=app_uid())) OR (app_role()='trainer' AND p) $$;
ALTER TABLE formations ENABLE ROW LEVEL SECURITY; ALTER TABLE formations FORCE ROW LEVEL SECURITY;
CREATE POLICY formation_select ON formations FOR SELECT USING (formation_read(district_id,published,level));
CREATE POLICY formation_write ON formations FOR ALL USING(app_role()='admin' OR (app_role()='dp' AND district_id=app_district())) WITH CHECK(app_role()='admin' OR (app_role()='dp' AND district_id=app_district()));
ALTER TABLE modules ENABLE ROW LEVEL SECURITY; ALTER TABLE modules FORCE ROW LEVEL SECURITY;
CREATE POLICY modules_read ON modules FOR SELECT USING(app_role() IN ('admin','dpg','dp') OR trainer_id=app_uid() OR (app_role()='learner' AND EXISTS(SELECT 1 FROM formations f WHERE f.id=formation_id AND f.published)));
CREATE POLICY modules_write ON modules FOR ALL USING(EXISTS(SELECT 1 FROM formations f WHERE f.id=formation_id AND (app_role()='admin' OR (app_role()='dp' AND f.district_id=app_district())))) WITH CHECK(EXISTS(SELECT 1 FROM formations f WHERE f.id=formation_id AND (app_role()='admin' OR (app_role()='dp' AND f.district_id=app_district()))));
ALTER TABLE enrollments ENABLE ROW LEVEL SECURITY; ALTER TABLE enrollments FORCE ROW LEVEL SECURITY;
CREATE POLICY enrollment_read ON enrollments FOR SELECT USING(user_id=app_uid() OR app_role() IN ('admin','dpg') OR (app_role()='dp' AND EXISTS(SELECT 1 FROM formations f WHERE f.id=formation_id AND f.district_id=app_district())) OR (app_role()='trainer' AND EXISTS(SELECT 1 FROM modules m WHERE m.formation_id=enrollments.formation_id AND m.trainer_id=app_uid())));
CREATE POLICY enrollment_insert ON enrollments FOR INSERT WITH CHECK(user_id=app_uid() AND app_role()='learner' AND EXISTS(SELECT 1 FROM formations f WHERE f.id=formation_id AND published));
CREATE POLICY enrollment_update ON enrollments FOR UPDATE USING(app_role()='admin' OR (app_role()='dp' AND EXISTS(SELECT 1 FROM formations f WHERE f.id=formation_id AND f.district_id=app_district()))) WITH CHECK(app_role()='admin' OR (app_role()='dp' AND EXISTS(SELECT 1 FROM formations f WHERE f.id=formation_id AND f.district_id=app_district())));
ALTER TABLE payments ENABLE ROW LEVEL SECURITY; ALTER TABLE payments FORCE ROW LEVEL SECURITY;
CREATE POLICY payment_read ON payments FOR SELECT USING(user_id=app_uid() OR app_role() IN ('admin','dpg') OR (app_role()='dp' AND EXISTS(SELECT 1 FROM enrollments e JOIN formations f ON f.id=e.formation_id WHERE e.id=enrollment_id AND f.district_id=app_district())));
CREATE POLICY payment_insert ON payments FOR INSERT WITH CHECK(app_role()='learner' AND user_id=app_uid() AND EXISTS(SELECT 1 FROM enrollments e WHERE e.id=enrollment_id AND e.user_id=app_uid() AND e.status='pending'));
CREATE POLICY payment_update ON payments FOR UPDATE USING(app_role()='admin' OR (app_role()='dp' AND EXISTS(SELECT 1 FROM enrollments e JOIN formations f ON f.id=e.formation_id WHERE e.id=enrollment_id AND f.district_id=app_district()))) WITH CHECK(app_role()='admin' OR (app_role()='dp' AND EXISTS(SELECT 1 FROM enrollments e JOIN formations f ON f.id=e.formation_id WHERE e.id=enrollment_id AND f.district_id=app_district())));
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY; ALTER TABLE attendance FORCE ROW LEVEL SECURITY;
CREATE POLICY attendance_read ON attendance FOR SELECT USING(user_id=app_uid() OR app_role() IN ('admin','dpg') OR EXISTS(SELECT 1 FROM modules m JOIN formations f ON f.id=m.formation_id WHERE m.id=module_id AND ((app_role()='trainer' AND m.trainer_id=app_uid()) OR (app_role()='dp' AND f.district_id=app_district()))));
CREATE POLICY attendance_insert ON attendance FOR INSERT WITH CHECK(app_role()='trainer' AND scanned_by=app_uid() AND EXISTS(SELECT 1 FROM modules m WHERE m.id=module_id AND m.trainer_id=app_uid()));
CREATE FUNCTION redact_audit(j jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$ SELECT j-'password_hash'-'mfa_secret'-'code_hash'-'token_hash'-'badge_hash'-'badge_secret'-'reference_hash'-'email'-'name'-'data'-'object_key'-'body'-'description' $$;
CREATE FUNCTION audit_changes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE b jsonb; a jsonb;
BEGIN
 IF TG_OP<>'INSERT' THEN b=redact_audit(to_jsonb(OLD)); END IF;
 IF TG_OP<>'DELETE' THEN a=redact_audit(to_jsonb(NEW)); END IF;
 INSERT INTO audit_log(actor_id,actor_role,table_name,action,record_id,before_data,after_data) VALUES(app_uid(),app_role(),TG_TABLE_NAME,TG_OP,coalesce(a->>'id',b->>'id',a->>'user_id',b->>'user_id'),b,a);
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
ALTER FUNCTION audit_changes() OWNER TO chefunite_audit;
GRANT USAGE ON SCHEMA public TO chefunite_audit;
GRANT INSERT ON audit_log TO chefunite_audit; GRANT USAGE ON SEQUENCE audit_log_id_seq TO chefunite_audit;
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['districts','users','user_consents','email_codes','recovery_codes','password_resets','registration_drafts','files','professional_reviews','formations','modules','enrollments','payments','attendance','reports','deletion_requests'] LOOP EXECUTE format('CREATE TRIGGER audit_%I AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION audit_changes()',t,t); END LOOP; END $$;
GRANT USAGE ON SCHEMA public TO chefunite_app,chefunite_readonly;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO chefunite_app;
REVOKE ALL ON audit_log FROM chefunite_app;
GRANT SELECT ON audit_log TO chefunite_app;
GRANT SELECT ON districts,formations,modules,enrollments,payments,attendance,reports TO chefunite_readonly;
REVOKE ALL ON FUNCTION audit_changes() FROM PUBLIC;
INSERT INTO districts(name) VALUES('District de démonstration');
COMMIT;
