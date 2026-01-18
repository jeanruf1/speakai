import os
import json
import re
from openai import OpenAI
from sqlalchemy.orm import Session
from . import schemas, models

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

def generate_phrases(request: schemas.GenerateRequest, db: Session): 
    model = "gpt-4o-mini"
    
    # --- REGRAS DE DIFICULDADE REAIS ---
    if request.difficulty == "Iniciante":
        diff_prompt = "Esconda APENAS 1 palavra (substantivo ou adjetivo simples)."
    elif request.difficulty == "Intermediário":
        diff_prompt = "Esconda aleatoriamente entre 2 a 3 palavras."
    else: # Avançado
        diff_prompt = "MODO HARD: Esconda entre 40% a 60% das palavras da frase, incluindo verbos conjugados e preposições."

    prompt = f"""
    Aja como um app de ensino de idiomas rigoroso.
    Gere 1 desafio de conversação: {request.target_language} (Alvo) -> {request.native_language} (Base).
    Tópico: {request.topic} | Dificuldade: {request.difficulty}
    
    REGRAS CRÍTICAS (Siga ou falhará):
    1. 'translated_text': DEVE SER A FRASE EM {request.native_language} COMPLETA, SEM NENHUM "_" ou omição. O usuário precisa ler ela inteira para traduzir.
    2. 'original_text': Frase completa em {request.target_language}.
    3. {diff_prompt}
    4. 'hidden_meta': Array detalhado sobre CADA palavra escondida para dar dicas.

    Formato JSON ESTRITO:
    {{
      "phrases": [
        {{
          "original_text": "Naruto never gives up on his dreams.", 
          "translated_text": "Naruto nunca desiste de seus sonhos.",
          "hidden_indices": [2, 6],
          "hidden_meta": [
            {{ "index": 2, "word": "gives", "tip_translation": "desiste (verbo)", "tip_letter": "g" }},
            {{ "index": 6, "word": "dreams", "tip_translation": "sonhos", "tip_letter": "d" }}
          ]
        }}
      ]
    }}
    """

    try:
        response = client.chat.completions.create(
            model=model,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.7,
            response_format={"type": "json_object"}
        )

        data = json.loads(response.choices[0].message.content)
        raw_phrases = data.get("phrases", [])
        
        processed_phrases = []
        for p in raw_phrases:
            # Garante a máscara no texto em inglês
            masked = create_masked_text(p["original_text"], p["hidden_indices"])
            
            meta_list = p.get("hidden_meta", [])
            # Se a IA esqueceu de gerar meta, geramos um fallback simples
            if not meta_list:
                words = p["original_text"].split()
                for idx in p["hidden_indices"]:
                    if idx < len(words):
                        meta_list.append({
                            "index": idx,
                            "word": words[idx],
                            "tip_translation": "Tradução indisponível",
                            "tip_letter": words[idx][0]
                        })

            processed_phrases.append({
                "original_text": p["original_text"],
                "translated_text": p["translated_text"],
                "masked_text": masked,
                "hidden_indices": p["hidden_indices"],
                "hidden_meta": meta_list # Agora garantido
            })
            
        return processed_phrases

    except Exception as e:
        print(f"Erro IA: {e}")
        return []

# --- VALIDAÇÃO SEMÂNTICA (O JUIZ) ---
def validate_user_speech(original_text: str, user_text: str, hidden_indices: list[int]):
    """
    Analisa se o usuário acertou, errou ou 'quase' acertou.
    """
    prompt = f"""
    Contexto: O usuário está tentando completar a frase: "{original_text}".
    Ele falou: "{user_text}".
    
    Analise APENAS as palavras que estavam faltando (indices: {hidden_indices}).
    
    Regras de Feedback:
    1. Se ele acertou a palavra exata -> is_correct: true.
    2. Se ele usou um sinônimo perfeito ou erro gramatical leve (ex: "want" em vez de "wants") -> is_correct: true, mas avise no feedback.
    3. Se errou -> is_correct: false.

    Retorne JSON: {{ "is_correct": bool, "feedback": "Mensagem curta e amigável em Português" }}
    Exemplo feedback quase: "Aceitei 'want', mas o correto gramaticalmente seria 'wants' aqui."
    """
    
    try:
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": prompt}],
            response_format={"type": "json_object"}
        )
        return json.loads(response.choices[0].message.content)
    except:
        return {"is_correct": False, "feedback": "Erro na validação."}

def transcribe_audio_service(file_path: str, db: Session = None):
    audio_file = open(file_path, "rb")
    return client.audio.transcriptions.create(
        model="whisper-1", file=audio_file, response_format="text"
    )

def create_masked_text(text: str, indices: list[int]) -> str:
    words = re.findall(r"[\w']+|[.,!?;]", text)
    for index in indices:
        if 0 <= index < len(words):
            words[index] = "_" * len(words[index])
    return " ".join(words).replace(" .", ".").replace(" ,", ",").replace(" ?", "?")