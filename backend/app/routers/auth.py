from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app import database, models, schemas
# Em produção use passlib para hash de senha! Aqui simplificado para demo.

router = APIRouter()

@router.post("/register", response_model=schemas.UserResponse)
def register(user: schemas.UserCreate, db: Session = Depends(database.get_db)):
    db_user = db.query(models.User).filter(models.User.email == user.email).first()
    if db_user:
        raise HTTPException(status_code=400, detail="Email já registrado")
    
    # Simulação de hash (use bcrypt na vida real)
    fake_hashed_password = user.password + "notreallyhashed"
    
    new_user = models.User(
        email=user.email, 
        hashed_password=fake_hashed_password,
        full_name=user.full_name
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user

@router.post("/login", response_model=schemas.UserResponse)
def login(user: schemas.UserLogin, db: Session = Depends(database.get_db)):
    db_user = db.query(models.User).filter(models.User.email == user.email).first()
    if not db_user:
        raise HTTPException(status_code=400, detail="Email não encontrado")
    
    # Validação simples
    if db_user.hashed_password != user.password + "notreallyhashed":
         raise HTTPException(status_code=400, detail="Senha incorreta")
         
    return db_user

@router.post("/update-progress/{user_id}")
def update_progress(user_id: int, db: Session = Depends(database.get_db)):
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if user:
        user.daily_challenges_completed += 1
        # Lógica simples de streak: se completou 10, ganha fogo
        if user.daily_challenges_completed >= 10:
            user.streak_count += 1
            user.daily_challenges_completed = 0 # Reseta para o próximo dia
            db.commit()
            return {"status": "level_up", "streak": user.streak_count}
        
        db.commit()
        return {"status": "progress", "completed": user.daily_challenges_completed}
    return {"error": "User not found"}