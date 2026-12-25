import os
import csv
import io
import shutil
from pathlib import Path
from datetime import datetime, timedelta

from fastapi import FastAPI, Depends, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from jose import JWTError, jwt
from pydantic import BaseModel
from sqlalchemy import create_engine, Column, Integer, String, Float, select, func, inspect, text
from sqlalchemy.orm import declarative_base, Session, sessionmaker

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./campus.db")
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg://", 1)
elif DATABASE_URL.startswith("postgresql://") and "+psycopg" not in DATABASE_URL:
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
Base = declarative_base()

JWT_SECRET = os.getenv("JWT_SECRET", "change-this-local-development-secret")
JWT_ALGORITHM = "HS256"
security = HTTPBearer()


UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "./uploads"))
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


class Student(Base):
    __tablename__ = "students"
    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False, index=True)
    phone = Column(String, unique=True, nullable=False, index=True)
    college = Column(String, nullable=False, index=True)
    department = Column(String, nullable=False, index=True)
    graduation_year = Column(Integer, default=2026, index=True)
    status = Column(String, default="Registered")
    online_score = Column(Float, nullable=True)
    technical_status = Column(String, default="Pending")
    hr_status = Column(String, default="Pending")
    rejection_reason = Column(String, nullable=True)
    resume_url = Column(String, nullable=True)


class College(Base):
    __tablename__ = "colleges"
    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False, unique=True, index=True)
    location = Column(String, nullable=False)
    tier = Column(String, default="B")
    contact = Column(String, nullable=False)


class Drive(Base):
    __tablename__ = "drives"
    id = Column(Integer, primary_key=True)
    title = Column(String, nullable=False)
    college = Column(String, nullable=False, index=True)
    date = Column(String, nullable=False)
    positions = Column(Integer, nullable=False)
    status = Column(String, default="Active")


Base.metadata.create_all(engine)
with engine.begin() as connection:
    existing = {column["name"] for column in inspect(engine).get_columns("students")}
    if "graduation_year" not in existing: connection.execute(text("ALTER TABLE students ADD COLUMN graduation_year INTEGER DEFAULT 2026"))
    if "rejection_reason" not in existing: connection.execute(text("ALTER TABLE students ADD COLUMN rejection_reason VARCHAR"))

def seed_demo_data():
    with SessionLocal() as db:
        if db.scalar(select(func.count()).select_from(College)) == 0:
            db.add_all([
                College(name="IIT Madras", location="Chennai, Tamil Nadu", tier="A", contact="placement@iitm.ac.in"),
                College(name="NIT Trichy", location="Tiruchirappalli, Tamil Nadu", tier="A", contact="placements@nitt.edu"),
                College(name="VIT Vellore", location="Vellore, Tamil Nadu", tier="A", contact="careers@vit.ac.in"),
                College(name="Anna University", location="Chennai, Tamil Nadu", tier="B", contact="placement@annauniv.edu"),
            ])
        db.flush()
        college_names = list(db.scalars(select(College.name).order_by(College.id)))
        locations = ["Chennai, Tamil Nadu", "Bengaluru, Karnataka", "Hyderabad, Telangana", "Pune, Maharashtra", "Delhi, NCR", "Kochi, Kerala", "Coimbatore, Tamil Nadu"]
        while len(college_names) < 30:
            n = len(college_names) + 1
            name = f"Campus Partner Institute {n:02d}"
            db.add(College(name=name, location=locations[(n - 1) % len(locations)], tier=["A", "B", "C"][(n - 1) % 3], contact=f"placement{n:02d}@campus.example"))
            college_names.append(name)
        db.flush()

        drive_count = db.scalar(select(func.count()).select_from(Drive)) or 0
        if drive_count == 0:
            db.add_all([
                Drive(title="Hyundai Engineering Graduate Drive", college="IIT Madras", date="2026-08-12", positions=18, status="Active"),
                Drive(title="Campus Technology Hiring 2026", college="NIT Trichy", date="2026-08-20", positions=12, status="Active"),
                Drive(title="Mobility Systems Internship", college="VIT Vellore", date="2026-09-03", positions=20, status="Upcoming"),
            ])
            db.flush()
        drive_count = db.scalar(select(func.count()).select_from(Drive)) or 0
        while drive_count < 30:
            n = drive_count + 1
            college = college_names[(n - 1) % len(college_names)]
            month = 1 + ((n - 1) // 10)
            day = 5 + ((n - 1) % 10) * 2
            db.add(Drive(title=f"Hyundai Campus Hiring Drive {n:02d}", college=college, date=f"2027-{month:02d}-{day:02d}", positions=8 + (n % 18), status="Upcoming" if n % 3 else "Active"))
            drive_count += 1

        if (db.scalar(select(func.count()).select_from(Student)) or 0) == 0:
            db.add_all([
                Student(name="Aarav Raman", email="aarav.raman@example.edu", phone="9000001001", college="IIT Madras", department="Computer Science", graduation_year=2026, status="Selected", online_score=92, technical_status="Cleared", hr_status="Selected"),
                Student(name="Diya Nair", email="diya.nair@example.edu", phone="9000001002", college="NIT Trichy", department="Mechanical Engineering", graduation_year=2026, status="HR Interview", online_score=86, technical_status="Cleared", hr_status="Pending"),
                Student(name="Kabir Shah", email="kabir.shah@example.edu", phone="9000001003", college="VIT Vellore", department="Electronics", graduation_year=2027, status="Technical Interview", online_score=78),
                Student(name="Meera Iyer", email="meera.iyer@example.edu", phone="9000001004", college="Anna University", department="Information Technology", graduation_year=2026, status="Online Test", online_score=67),
                Student(name="Rohan Das", email="rohan.das@example.edu", phone="9000001005", college="IIT Madras", department="Electrical Engineering", graduation_year=2027),
                Student(name="Ananya Rao", email="ananya.rao@example.edu", phone="9000001006", college="NIT Trichy", department="Computer Science", graduation_year=2026, status="Rejected", online_score=48, rejection_reason="Online test score below qualifying threshold"),
            ])
            db.flush()
        departments = ["Computer Science", "Mechanical Engineering", "Electrical Engineering", "Electronics", "Information Technology", "Automotive Engineering"]
        stage_data = {
            "Registered": (None, "Pending", "Pending", None),
            "Online Test": (None, "Pending", "Pending", None),
            "Technical Interview": ("score", "Pending", "Pending", None),
            "HR Interview": ("score", "Technical Cleared", "Pending", None),
            "Selected": ("score", "Technical Cleared", "Selected", None),
            "Rejected": ("score", "Technical Rejected", "Rejected", "Did not meet the round qualification criteria"),
        }
        sequence = db.scalar(select(func.count()).select_from(Student)) or 0
        for stage, (score_kind, technical, hr, rejection) in stage_data.items():
            stage_count = db.scalar(select(func.count()).select_from(Student).where(Student.status == stage)) or 0
            while stage_count < 30:
                sequence += 1
                score = None if stage == "Registered" else (42 + ((sequence * 7) % 58) if stage == "Online Test" else 62 + ((sequence * 5) % 39))
                db.add(Student(
                    name=f"Demo Candidate {sequence:03d}",
                    email=f"demo.candidate{sequence:03d}@example.edu",
                    phone=f"9100{sequence:06d}",
                    college=college_names[(sequence - 1) % len(college_names)],
                    department=departments[(sequence - 1) % len(departments)],
                    graduation_year=2026 + (sequence % 2),
                    status=stage,
                    online_score=score,
                    technical_status=technical,
                    hr_status=hr,
                    rejection_reason=rejection,
                ))
                stage_count += 1
        db.commit()

seed_demo_data()

app = FastAPI(title="Hyundai CampusConnect API", version="1.0.0")

origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]
frontend_origin = "https://campusconnect-web-kq7a.onrender.com"
if frontend_origin not in origins:
    origins.append(frontend_origin)
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def require_auth(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(
            credentials.credentials,
            JWT_SECRET,
            algorithms=[JWT_ALGORITHM]
        )

        email = payload.get("sub")

        if not email:
            raise HTTPException(
                status_code=401,
                detail="Invalid authentication token"
            )

        return email

    except JWTError:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token. Please log in again."
        )



class LoginRequest(BaseModel):
    email: str
    password: str


class StudentCreate(BaseModel):
    name: str
    email: str
    phone: str
    college: str
    department: str
    graduation_year: int = 2026


class CollegeCreate(BaseModel):
    name: str
    location: str
    tier: str = "B"
    contact: str


class DriveCreate(BaseModel):
    title: str
    college: str
    date: str
    positions: int


class ScoreUpdate(BaseModel):
    score: float


class InterviewUpdate(BaseModel):
    stage: str
    status: str
    rejection_reason: str | None = None


class BulkInterviewUpdate(BaseModel):
    student_ids: list[int]
    stage: str
    status: str
    rejection_reason: str | None = None


def student_json(student: Student):
    return {
        "id": student.id,
        "name": student.name,
        "email": student.email,
        "phone": student.phone,
        "college": student.college,
        "department": student.department,
        "graduation_year": student.graduation_year,
        "status": student.status,
        "online_score": student.online_score,
        "technical_status": student.technical_status,
        "hr_status": student.hr_status,
        "rejection_reason": student.rejection_reason,
        "resume_url": student.resume_url,
    }


@app.get("/health")
def health():
    return {"status": "ok", "database": "connected"}


@app.post("/auth/login")
def login(payload: LoginRequest):
    if not payload.email or not payload.password:
        raise HTTPException(status_code=400, detail="Email and password are required")
    token = jwt.encode(
        {"sub": payload.email, "exp": datetime.utcnow() + timedelta(hours=12)},
        JWT_SECRET,
        algorithm=JWT_ALGORITHM,
    )
    return {"access_token": token, "token_type": "bearer", "email": payload.email}


@app.get("/students", dependencies=[Depends(require_auth)])
def list_students(search: str = "", college: str = "", department: str = "", graduation_year: int | None = None, stage: str = "", limit: int = 100, offset: int = 0, db: Session = Depends(get_db)):
    query = select(Student)
    if search: query = query.where(Student.name.ilike(f"%{search}%") | Student.email.ilike(f"%{search}%") | Student.college.ilike(f"%{search}%"))
    if college: query = query.where(Student.college == college)
    if department: query = query.where(Student.department == department)
    if graduation_year: query = query.where(Student.graduation_year == graduation_year)
    if stage: query = query.where(Student.status == stage)
    return [student_json(s) for s in db.scalars(query.order_by(Student.id.desc()).offset(max(offset, 0)).limit(min(max(limit, 1), 500)))]


@app.post("/students", dependencies=[Depends(require_auth)])
def create_student(payload: StudentCreate, db: Session = Depends(get_db)):
    existing_email = db.scalar(select(Student).where(Student.email == payload.email.lower()))
    if existing_email:
        raise HTTPException(status_code=409, detail="A student with this email already exists")
    existing_phone = db.scalar(select(Student).where(Student.phone == payload.phone))
    if existing_phone:
        raise HTTPException(status_code=409, detail="A student with this phone number already exists")
    data = payload.model_dump()
    data["email"] = payload.email.lower()
    student = Student(**data)
    db.add(student)
    db.commit()
    db.refresh(student)
    return student_json(student)


@app.post("/students/import-csv", dependencies=[Depends(require_auth)])
async def import_csv(file: UploadFile = File(...), db: Session = Depends(get_db)):
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a CSV file")
    content = (await file.read()).decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(content))
    required = {"name", "email", "phone", "college", "department"}
    if not reader.fieldnames or not required.issubset({name.strip().lower() for name in reader.fieldnames}):
        raise HTTPException(status_code=400, detail="CSV headers must include name, email, phone, college, department")
    imported = 0
    results = []
    seen_emails, seen_phones = set(), set()
    for row_number, row in enumerate(reader, start=2):
        normalized = {str(key).strip().lower(): str(value or "").strip() for key, value in row.items()}
        errors = [f"Missing required field: {key}" for key in sorted(required) if not normalized.get(key)]
        email = normalized.get("email", "").lower(); phone = normalized.get("phone", "")
        if email and "@" not in email: errors.append("Invalid email")
        if email and (email in seen_emails or db.scalar(select(Student).where(Student.email == email))): errors.append("Duplicate email")
        if phone and (phone in seen_phones or db.scalar(select(Student).where(Student.phone == phone))): errors.append("Duplicate phone number")
        if email: seen_emails.add(email)
        if phone: seen_phones.add(phone)
        year = normalized.get("graduation_year") or "2026"
        if not year.isdigit() or not 2000 <= int(year) <= 2100: errors.append("Graduation year must be between 2000 and 2100")
        if errors: results.append({"row": row_number, "success": False, "reason": "; ".join(errors)}); continue
        db.add(Student(name=normalized["name"], email=email, phone=phone, college=normalized["college"], department=normalized["department"], graduation_year=int(year)))
        imported += 1; results.append({"row": row_number, "success": True, "reason": "Imported"})
    db.commit()
    return {"imported": imported, "failed": len(results)-imported, "results": results}

@app.get("/students/import-template", dependencies=[Depends(require_auth)])
def student_import_template():
    return {"headers": ["name", "email", "phone", "college", "department", "graduation_year"]}

@app.get("/colleges/import-template", dependencies=[Depends(require_auth)])
def college_import_template():
    return {"headers": ["name", "location", "tier", "contact"]}


@app.get("/students/import-template.csv", dependencies=[Depends(require_auth)])
def student_csv_template():
    content = "name,email,phone,college,department,graduation_year\nAarav Raman,aarav@example.edu,9000000001,IIT Madras,Computer Science,2026\n"
    return Response(content, media_type="text/csv", headers={"Content-Disposition": "attachment; filename=student-import-template.csv"})


@app.get("/colleges/import-template.csv", dependencies=[Depends(require_auth)])
def college_csv_template():
    content = "name,location,tier,contact\nIIT Madras,Chennai,A,placement@iitm.ac.in\n"
    return Response(content, media_type="text/csv", headers={"Content-Disposition": "attachment; filename=college-import-template.csv"})


@app.post("/students/csv-preview", dependencies=[Depends(require_auth)])
async def preview_student_csv(file: UploadFile = File(...), db: Session = Depends(get_db)):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a CSV file")
    reader = csv.DictReader(io.StringIO((await file.read()).decode("utf-8-sig")))
    required = {"name", "email", "phone", "college", "department"}
    if not reader.fieldnames or not required.issubset({h.strip().lower() for h in reader.fieldnames}):
        raise HTTPException(status_code=400, detail="CSV headers must include name, email, phone, college, department")
    results = []
    seen_emails, seen_phones = set(), set()
    for row_number, row in enumerate(reader, start=2):
        values = {str(k).strip().lower(): str(v or "").strip() for k, v in row.items()}
        errors = [f"Missing required field: {key}" for key in sorted(required) if not values.get(key)]
        email = values.get("email", "").lower()
        phone = values.get("phone", "")
        if email and "@" not in email:
            errors.append("Invalid email")
        if email and (email in seen_emails or db.scalar(select(Student).where(Student.email == email))):
            errors.append("Duplicate email")
        if phone and (phone in seen_phones or db.scalar(select(Student).where(Student.phone == phone))):
            errors.append("Duplicate phone number")
        seen_emails.add(email)
        seen_phones.add(phone)
        year = values.get("graduation_year") or "2026"
        if not year.isdigit() or not 2000 <= int(year) <= 2100:
            errors.append("Graduation year must be between 2000 and 2100")
        results.append({"row": row_number, "data": values, "valid": not errors, "reason": "; ".join(errors) if errors else "Ready to import"})
    return {"preview": results, "valid": sum(1 for r in results if r["valid"]), "invalid": sum(1 for r in results if not r["valid"])}


@app.post("/colleges/csv-preview", dependencies=[Depends(require_auth)])
async def preview_college_csv(file: UploadFile = File(...), db: Session = Depends(get_db)):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a CSV file")
    reader = csv.DictReader(io.StringIO((await file.read()).decode("utf-8-sig")))
    required = {"name", "location", "contact"}
    if not reader.fieldnames or not required.issubset({h.strip().lower() for h in reader.fieldnames}):
        raise HTTPException(status_code=400, detail="CSV headers must include name, location, contact")
    results = []
    seen = set()
    for row_number, row in enumerate(reader, start=2):
        values = {str(k).strip().lower(): str(v or "").strip() for k, v in row.items()}
        errors = [f"Missing required field: {key}" for key in sorted(required) if not values.get(key)]
        key = values.get("name", "").casefold()
        if key and (key in seen or db.scalar(select(College).where(func.lower(College.name) == key))):
            errors.append("College already exists")
        seen.add(key)
        results.append({"row": row_number, "data": values, "valid": not errors, "reason": "; ".join(errors) if errors else "Ready to import"})
    return {"preview": results, "valid": sum(1 for r in results if r["valid"]), "invalid": sum(1 for r in results if not r["valid"])}

@app.post("/colleges/import-csv", dependencies=[Depends(require_auth)])
async def import_colleges(file: UploadFile = File(...), db: Session = Depends(get_db)):
    if not file.filename or not file.filename.lower().endswith(".csv"): raise HTTPException(status_code=400, detail="Please upload a CSV file")
    reader = csv.DictReader(io.StringIO((await file.read()).decode("utf-8-sig")))
    required = {"name", "location", "contact"}
    if not reader.fieldnames or not required.issubset({h.strip().lower() for h in reader.fieldnames}): raise HTTPException(status_code=400, detail="CSV headers must include name, location, contact; tier is optional")
    results=[]; seen=set(); imported=0
    for row_number, row in enumerate(reader, start=2):
        values={str(k).strip().lower():str(v or "").strip() for k,v in row.items()}
        errors=[f"Missing required field: {key}" for key in sorted(required) if not values.get(key)]
        key=values.get("name", "").casefold()
        if key and (key in seen or db.scalar(select(College).where(func.lower(College.name)==key))): errors.append("College already exists")
        if key: seen.add(key)
        if errors: results.append({"row":row_number,"success":False,"reason":"; ".join(errors)}); continue
        db.add(College(name=values["name"], location=values["location"], tier=values.get("tier") or "B", contact=values["contact"]))
        imported+=1; results.append({"row":row_number,"success":True,"reason":"Imported"})
    db.commit()
    return {"imported":imported,"failed":len(results)-imported,"results":results}


@app.post("/students/{student_id}/resume", dependencies=[Depends(require_auth)])
async def upload_resume(student_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)):
    student = db.get(Student, student_id)
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    suffix = Path(file.filename or "resume").suffix.lower()
    if suffix not in {".pdf", ".doc", ".docx"}:
        raise HTTPException(status_code=400, detail="Resume must be PDF, DOC, or DOCX")
    filename = f"{student_id}-{int(datetime.utcnow().timestamp())}{suffix}"
    path = UPLOAD_DIR / filename
    with path.open("wb") as output:
        shutil.copyfileobj(file.file, output)
    student.resume_url = f"/uploads/{filename}"
    db.commit()
    return {"resume_url": student.resume_url}


@app.post("/students/{student_id}/online-test", dependencies=[Depends(require_auth)])
def update_score(student_id: int, payload: ScoreUpdate, db: Session = Depends(get_db)):
    if payload.score < 0 or payload.score > 100:
        raise HTTPException(status_code=400, detail="Score must be between 0 and 100")
    student = db.get(Student, student_id)
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    student.online_score = payload.score
    student.status = "Online Test"
    db.commit()
    db.refresh(student)
    return student_json(student)


@app.post("/students/{student_id}/interview", dependencies=[Depends(require_auth)])
def update_interview(student_id: int, payload: InterviewUpdate, db: Session = Depends(get_db)):
    student = db.get(Student, student_id)
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    if payload.stage == "technical":
        student.technical_status = payload.status
        student.status = "HR Interview" if payload.status == "Technical Cleared" else "Rejected" if "Rejected" in payload.status else "Technical Interview"
    elif payload.stage == "hr":
        student.hr_status = payload.status
        student.status = "Selected" if payload.status == "Selected" else "Rejected" if payload.status == "Rejected" else "HR Interview"
    else:
        raise HTTPException(status_code=400, detail="Invalid interview stage")
    if "Rejected" in payload.status:
        if not payload.rejection_reason or not payload.rejection_reason.strip():
            raise HTTPException(status_code=400, detail="Rejection reason is required")
        student.rejection_reason = payload.rejection_reason.strip()
    db.commit()
    db.refresh(student)
    return student_json(student)


@app.post("/bulk/students/interview", dependencies=[Depends(require_auth)])
def bulk_update_interview(payload: BulkInterviewUpdate, db: Session = Depends(get_db)):
    if not payload.student_ids:
        raise HTTPException(status_code=400, detail="Select at least one student")
    if payload.stage not in {"technical", "hr"}:
        raise HTTPException(status_code=400, detail="Invalid interview stage")
    if "Rejected" in payload.status and not (payload.rejection_reason or "").strip():
        raise HTTPException(status_code=400, detail="Rejection reason is required")
    updated = []
    for student_id in set(payload.student_ids):
        student = db.get(Student, student_id)
        if not student:
            raise HTTPException(status_code=404, detail=f"Student {student_id} not found; no candidates were updated")
        if payload.stage == "technical":
            if (student.online_score or 0) < 60:
                raise HTTPException(status_code=400, detail=f"{student.name} has not met the online test threshold")
            student.technical_status = payload.status
            student.status = "HR Interview" if payload.status == "Technical Cleared" else "Rejected" if "Rejected" in payload.status else "Technical Interview"
        elif payload.stage == "hr":
            if student.technical_status not in {"Cleared", "Technical Cleared"}:
                raise HTTPException(status_code=400, detail=f"{student.name} has not cleared the technical round")
            student.hr_status = payload.status
            student.status = "Selected" if payload.status == "Selected" else "Rejected" if payload.status == "Rejected" else "HR Interview"
            if payload.status == "Rejected":
                student.rejection_reason = payload.rejection_reason.strip()
        if "Rejected" in payload.status and payload.stage == "technical":
            student.rejection_reason = payload.rejection_reason.strip()
        else:
            raise HTTPException(status_code=400, detail="Invalid interview stage")
        updated.append(student_id)
    db.commit()
    return {"updated": updated, "count": len(updated)}


@app.get("/reports/summary", dependencies=[Depends(require_auth)])
def report_summary(db: Session = Depends(get_db)):
    students = list(db.scalars(select(Student)))
    colleges = list(db.scalars(select(College)))
    drives = list(db.scalars(select(Drive)))
    online_attempted = [s for s in students if s.online_score is not None]
    online_pass_count = sum((s.online_score or 0) >= 60 for s in online_attempted)
    return {
        "applicant_count": len(students),
        "college_count": len(colleges),
        "drive_count": len(drives),
        "selected_count": sum(s.status == "Selected" for s in students),
        "online_attempt_count": len(online_attempted),
        "online_pass_count": online_pass_count,
        "online_pass_rate": round(online_pass_count / len(online_attempted) * 100, 1) if online_attempted else 0,
        "technical_clear_count": sum(s.technical_status == "Cleared" for s in students),
    }


@app.get("/reports/students.csv", dependencies=[Depends(require_auth)])
def export_students_csv(college: str = "", department: str = "", graduation_year: int | None = None, stage: str = "", db: Session = Depends(get_db)):
    query = select(Student)
    if college:
        query = query.where(Student.college == college)
    if department:
        query = query.where(Student.department == department)
    if graduation_year:
        query = query.where(Student.graduation_year == graduation_year)
    if stage:
        query = query.where(Student.status == stage)
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["name", "email", "phone", "college", "department", "graduation_year", "stage", "online_score", "technical_status", "hr_status", "rejection_reason"])
    for student in db.scalars(query.order_by(Student.name.asc())):
        writer.writerow([student.name, student.email, student.phone, student.college, student.department, student.graduation_year, student.status, student.online_score or "", student.technical_status, student.hr_status, student.rejection_reason or ""])
    return Response(output.getvalue(), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=student-report.csv"})


@app.get("/colleges", dependencies=[Depends(require_auth)])
def list_colleges(search: str = "", tier: str = "", limit: int = 100, offset: int = 0, db: Session = Depends(get_db)):
    query = select(College)
    if search:
        query = query.where(College.name.ilike(f"%{search}%") | College.location.ilike(f"%{search}%"))
    if tier:
        query = query.where(College.tier == tier)
    items = db.scalars(query.order_by(College.name.asc()).offset(max(offset, 0)).limit(min(max(limit, 1), 500)))
    return [{"id": c.id, "name": c.name, "location": c.location, "tier": c.tier, "contact": c.contact} for c in items]


@app.get("/colleges/page", dependencies=[Depends(require_auth)])
def college_page(search: str = "", tier: str = "", page: int = 1, page_size: int = 10, db: Session = Depends(get_db)):
    query = select(College)
    if search:
        query = query.where(College.name.ilike(f"%{search}%") | College.location.ilike(f"%{search}%"))
    if tier:
        query = query.where(College.tier == tier)
    total = len(list(db.scalars(query)))
    items = db.scalars(query.order_by(College.name.asc()).offset(max(page - 1, 0) * page_size).limit(min(max(page_size, 1), 100)))
    return {"items": [{"id": c.id, "name": c.name, "location": c.location, "tier": c.tier, "contact": c.contact} for c in items], "total": total}


@app.post("/colleges", dependencies=[Depends(require_auth)])
def create_college(payload: CollegeCreate, db: Session = Depends(get_db)):
    college = College(**payload.model_dump())
    db.add(college)
    db.commit()
    db.refresh(college)
    return {"id": college.id, "name": college.name, "location": college.location, "tier": college.tier, "contact": college.contact}


@app.get("/drives", dependencies=[Depends(require_auth)])
def list_drives(search: str = "", college: str = "", status: str = "", limit: int = 100, offset: int = 0, db: Session = Depends(get_db)):
    query = select(Drive)
    if search:
        query = query.where(Drive.title.ilike(f"%{search}%") | Drive.college.ilike(f"%{search}%"))
    if college:
        query = query.where(Drive.college == college)
    if status:
        query = query.where(Drive.status == status)
    items = db.scalars(query.order_by(Drive.date.desc()).offset(max(offset, 0)).limit(min(max(limit, 1), 500)))
    return [{"id": d.id, "title": d.title, "college": d.college, "date": d.date, "positions": d.positions, "status": d.status} for d in items]


@app.get("/drives/page", dependencies=[Depends(require_auth)])
def drive_page(search: str = "", college: str = "", status: str = "", page: int = 1, page_size: int = 10, db: Session = Depends(get_db)):
    query = select(Drive)
    if search:
        query = query.where(Drive.title.ilike(f"%{search}%") | Drive.college.ilike(f"%{search}%"))
    if college:
        query = query.where(Drive.college == college)
    if status:
        query = query.where(Drive.status == status)
    total = len(list(db.scalars(query)))
    items = db.scalars(query.order_by(Drive.date.desc()).offset(max(page - 1, 0) * page_size).limit(min(max(page_size, 1), 100)))
    return {"items": [{"id": d.id, "title": d.title, "college": d.college, "date": d.date, "positions": d.positions, "status": d.status} for d in items], "total": total}


@app.post("/drives", dependencies=[Depends(require_auth)])
def create_drive(payload: DriveCreate, db: Session = Depends(get_db)):
    drive = Drive(**payload.model_dump())
    db.add(drive)
    db.commit()
    db.refresh(drive)
    return {"id": drive.id, "title": drive.title, "college": drive.college, "date": drive.date, "positions": drive.positions, "status": drive.status}
