from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, Text, Boolean, Float
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from .database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True)
    hashed_password = Column(String)
    full_name = Column(String)
    
    # Gamification
    streak_count = Column(Integer, default=0)
    last_practice_date = Column(DateTime(timezone=True), nullable=True)
    daily_challenges_completed = Column(Integer, default=0)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # --- CORRECTION HERE: Define the relationship ---
    attempts = relationship("UserAttempt", back_populates="user") 

class Phrase(Base):
    __tablename__ = "phrases"

    id = Column(Integer, primary_key=True, index=True)
    original_text = Column(Text)
    translated_text = Column(Text)
    hidden_indices = Column(String) # Stored as JSON string "[1, 2]"

class UserAttempt(Base):
    __tablename__ = "user_attempts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    
    # You might want to link to a phrase, or just store the text
    # phrase_id = Column(Integer, ForeignKey("phrases.id")) 
    
    audio_transcription = Column(Text)
    is_correct = Column(Boolean)
    ai_feedback = Column(Text)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # --- CORRECTION HERE: Match the back_populates name ---
    user = relationship("User", back_populates="attempts")

class LLMLog(Base):
    __tablename__ = 'llm_logs'
    
    id = Column(Integer, primary_key=True, index=True)
    user_identifier = Column(String)
    request_type = Column(String)
    model_used = Column(String)
    input_tokens = Column(Integer)
    output_tokens = Column(Integer)
    total_tokens = Column(Integer)
    cost_usd = Column(Float)
    created_at = Column(DateTime(timezone=True), server_default=func.now())