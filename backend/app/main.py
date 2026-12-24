import os
import csv
import io
import shutil
from pathlib import Path
from datetime import datetime, timedelta

from fastapi import FastAPI, Depends, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from pydantic import BaseModel
from sqlalchemy import create_engine, Column, Integer, String, Float, select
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
    email = Column(String, unique=True, nullable=False)
    phone = Column(String, unique=True, nullable=False)
    college = Column(String, nullable=False)
    department = Column(String, nullable=False)
    status = Column(String, default="Registered")
    online_score = Column(Float, nullable=True)
    technical_status = Column(String, default="Pending")
    hr_status = Column(String, default="Pending")
    resume_url = Column(String, nullable=True)


class College(Base):
    __tablename__ = "colleges"
    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    location = Column(String, nullable=False)
    tier = Column(String, default="B")
    contact = Column(String, nullable=False)


class Drive(Base):
    __tablename__ = "drives"
    id = Column(Integer, primary_key=True)
    title = Column(String, nullable=False)
    college = Column(String, nullable=False)
    date = Column(String, nullable=False)
    positions = Column(Integer, nullable=False)
    status = Column(String, default="Active")


Base.metadata.create_all(engine)

app = FastAPI(title="Hyundai CampusConnect API", version="1.0.0")

origins = [origin.strip() for origin in os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173",
).split(",") if origin.strip()]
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
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if not payload.get("sub"):
            raise HTTPException(status_code=401, detail="Invalid token")
        return payload
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")


class LoginRequest(BaseModel):
    email: str
    password: str


class StudentCreate(BaseModel):
    name: str
    email: str
    phone: str
    college: str
    department: str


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


def student_json(student: Student):
    return {
        "id": student.id,
        "name": student.name,
        "email": student.email,
        "phone": student.phone,
        "college": student.college,
        "department": student.department,
        "status": student.status,
        "online_score": student.online_score,
        "technical_status": student.technical_status,
        "hr_status": student.hr_status,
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


@app.get("/students")
def list_students(db: Session = Depends(get_db), _auth=Depends(require_auth)):
    return [student_json(s) for s in db.scalars(select(Student).order_by(Student.id.desc()))]


@app.post("/students")
def create_student(payload: StudentCreate, db: Session = Depends(get_db), _auth=Depends(require_auth)):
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


@app.post("/students/import-csv")
async def import_csv(file: UploadFile = File(...), db: Session = Depends(get_db), _auth=Depends(require_auth)):
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a CSV file")
    content = (await file.read()).decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(content))
    required = {"name", "email", "phone", "college", "department"}
    if not reader.fieldnames or not required.issubset({name.strip().lower() for name in reader.fieldnames}):
        raise HTTPException(status_code=400, detail="CSV headers must include name, email, phone, college, department")
    imported = 0
    skipped = 0
    for row in reader:
        normalized = {str(key).strip().lower(): str(value).strip() for key, value in row.items()}
        email = normalized["email"].lower()
        if not all(normalized.get(k) for k in required):
            skipped += 1
            continue
        if db.scalar(select(Student).where(Student.email == email)) or db.scalar(select(Student).where(Student.phone == normalized["phone"])):
            skipped += 1
            continue
        db.add(Student(name=normalized["name"], email=email, phone=normalized["phone"], college=normalized["college"], department=normalized["department"]))
        imported += 1
    db.commit()
    return {"imported": imported, "skipped": skipped}


@app.post("/students/{student_id}/resume")
async def upload_resume(student_id: int, file: UploadFile = File(...), db: Session = Depends(get_db), _auth=Depends(require_auth)):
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


@app.post("/students/{student_id}/online-test")
def update_score(student_id: int, payload: ScoreUpdate, db: Session = Depends(get_db), _auth=Depends(require_auth)):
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


@app.post("/students/{student_id}/interview")
def update_interview(student_id: int, payload: InterviewUpdate, db: Session = Depends(get_db), _auth=Depends(require_auth)):
    student = db.get(Student, student_id)
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    if payload.stage == "technical":
        student.technical_status = payload.status
        student.status = "Technical Interview" if payload.status != "Technical Cleared" else "HR Interview"
    elif payload.stage == "hr":
        student.hr_status = payload.status
        student.status = "Selected" if payload.status == "Selected" else "HR Interview"
    else:
        raise HTTPException(status_code=400, detail="Invalid interview stage")
    db.commit()
    db.refresh(student)
    return student_json(student)


@app.get("/colleges")
def list_colleges(db: Session = Depends(get_db), _auth=Depends(require_auth)):
    return [{"id": c.id, "name": c.name, "location": c.location, "tier": c.tier, "contact": c.contact} for c in db.scalars(select(College).order_by(College.id.desc()))]


@app.post("/colleges")
def create_college(payload: CollegeCreate, db: Session = Depends(get_db), _auth=Depends(require_auth)):
    college = College(**payload.model_dump())
    db.add(college)
    db.commit()
    db.refresh(college)
    return {"id": college.id, "name": college.name, "location": college.location, "tier": college.tier, "contact": college.contact}


@app.get("/drives")
def list_drives(db: Session = Depends(get_db), _auth=Depends(require_auth)):
    return [{"id": d.id, "title": d.title, "college": d.college, "date": d.date, "positions": d.positions, "status": d.status} for d in db.scalars(select(Drive).order_by(Drive.id.desc()))]


@app.post("/drives")
def create_drive(payload: DriveCreate, db: Session = Depends(get_db), _auth=Depends(require_auth)):
    drive = Drive(**payload.model_dump())
    db.add(drive)
    db.commit()
    db.refresh(drive)
    return {"id": drive.id, "title": drive.title, "college": drive.college, "date": drive.date, "positions": drive.positions, "status": drive.status}
