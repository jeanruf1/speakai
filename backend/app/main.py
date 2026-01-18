from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import text
from sqlalchemy.exc import OperationalError
import time

# Importações internas
from app import models, database
from app.routers import game, auth  # <--- Importa o arquivo game.py que arrumamos acima

app = FastAPI(
    title="SpeakAI API",
    description="API Profissional para Treinamento de Idiomas via LLM",
    version="1.0.0"
)

# --- CONFIGURAÇÃO DO CORS ---
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Libera geral para facilitar o desenvolvimento local
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- INCLUIR ROTAS ---
# Isso faz com que as rotas do game.py fiquem acessíveis em /api/v1/...
app.include_router(game.router, prefix="/api/v1", tags=["Game"])
app.include_router(auth.router, prefix="/api/v1/auth", tags=["Auth"])

# --- RETRY DO BANCO DE DADOS (Inicialização) ---
def create_tables_with_retry():
    max_retries = 10
    for i in range(max_retries):
        try:
            print(f"Tentativa de conexão com o Banco: {i+1}/{max_retries}")
            models.Base.metadata.create_all(bind=database.engine)
            print("--- SUCESSO: Tabelas Criadas! ---")
            break
        except OperationalError:
            print("Banco acordando... aguardando 3s")
            time.sleep(3)
        except Exception as e:
            print(f"Erro crítico ao criar tabelas: {e}")
            break

create_tables_with_retry()

@app.get("/health-check")
def health_check(db: Session = Depends(database.get_db)):
    try:
        db.execute(text("SELECT 1"))
        return {"status": "Database Connected & Healthy!"}
    except Exception as e:
        return {"status": "Error", "details": str(e)}

@app.get("/")
def read_root():
    return {"sistema": "SpeakAI", "status": "Online"}