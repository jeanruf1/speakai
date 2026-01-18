from pydantic import BaseModel
from typing import List, Optional

# O que o Frontend manda para nós
class GenerateRequest(BaseModel):
    target_language: str  # ex: "English"
    native_language: str  # ex: "Portuguese"
    topic: str            # ex: "Restaurant"
    difficulty: str       # ex: "Beginner"

# O que a IA devolve para nós (Estrutura interna)
class PhraseResponse(BaseModel):
    original_text: str       # "I would like a water"
    translated_text: str     # "Eu gostaria de uma água"
    masked_text: str
    hidden_indices: List[int]# [2, 4] -> esconde "like" e "water"

# O que a API devolve para o Frontend
class GameResponse(BaseModel):
    phrases: List[PhraseResponse]
    
class ValidateRequest(BaseModel):
    original_text: str
    user_speech: str
    hidden_indices: List[int]

class ValidateResponse(BaseModel):
    is_correct: bool
    feedback: str
    
    
# Adicione esta classe
class HiddenMeta(BaseModel):
    index: int
    word: str
    tip_translation: str
    tip_letter: str

# Atualize o PhraseResponse para incluir hidden_meta
class PhraseResponse(BaseModel):
    original_text: str
    translated_text: str
    masked_text: str
    hidden_indices: List[int]
    hidden_meta: List[HiddenMeta] = [] # <--- Campo novo opcional
    
    
    
# Auth
class UserCreate(BaseModel):
    email: str
    password: str
    full_name: str

class UserLogin(BaseModel):
    email: str
    password: str

class UserResponse(BaseModel):
    id: int
    email: str
    full_name: str
    streak_count: int
    daily_challenges_completed: int

# Game
class HiddenMeta(BaseModel):
    index: int
    word: str
    tip_translation: str
    tip_letter: str

class PhraseResponse(BaseModel):
    original_text: str
    translated_text: str
    masked_text: str
    hidden_indices: List[int]
    hidden_meta: List[HiddenMeta] = []

class GenerateRequest(BaseModel):
    target_language: str
    native_language: str
    topic: str
    difficulty: str

class GameResponse(BaseModel):
    phrases: List[PhraseResponse]

class ValidateRequest(BaseModel):
    original_text: str
    user_speech: str
    hidden_indices: List[int]

class ValidateResponse(BaseModel):
    is_correct: bool
    feedback: str