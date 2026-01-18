from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
import shutil
import os

# Importações internas
from app import schemas, services, database

router = APIRouter()

# --- ROTA 1: GERAR FRASES (JOGO) ---
@router.post("/generate-challenge", response_model=schemas.GameResponse)
def generate_challenge(
    request: schemas.GenerateRequest, 
    db: Session = Depends(database.get_db)
):
    """
    Gera frases com base no nível, agora incluindo dicas inteligentes ('tip')
    e escondendo palavras baseadas na gramática, não aleatoriamente.
    """
    phrases_data = services.generate_phrases(request, db)
    return {"phrases": phrases_data}


# --- ROTA 2: TRANSCRIÇÃO (WHISPER) ---
@router.post("/transcribe")
async def transcribe_audio(
    file: UploadFile = File(...), 
    db: Session = Depends(database.get_db)
):
    try:
        os.makedirs("temp_uploads", exist_ok=True)
        file_location = f"temp_uploads/{file.filename}"
        
        with open(file_location, "wb+") as file_object:
            shutil.copyfileobj(file.file, file_object)
            
        # Chama o Whisper (Services)
        transcription_text = services.transcribe_audio_service(file_location, db)
        
        # Limpa arquivo
        os.remove(file_location)
        
        return {
            "filename": file.filename,
            "text": transcription_text,
            "status": "success"
        }

    except Exception as e:
        print(f"❌ Erro no processamento: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# --- ROTA 3: VALIDAÇÃO INTELIGENTE (NOVO) ---
@router.post("/validate-speech", response_model=schemas.ValidateResponse)
def validate_speech(
    request: schemas.ValidateRequest,
    db: Session = Depends(database.get_db)
):
    """
    Recebe o texto original e o que o usuário falou.
    A IA julga se está semanticamente correto (aceita sinônimos).
    """
    result = services.validate_user_speech(
        original_text=request.original_text,
        user_text=request.user_speech,
        hidden_indices=request.hidden_indices
    )
    
    return result