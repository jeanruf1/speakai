'use client';

import React, { useState, useRef } from 'react';

// --- TIPOS ---
type Screen = 'AUTH' | 'DASHBOARD' | 'SETUP' | 'GAME';
type Difficulty = 'Iniciante' | 'Intermediário' | 'Avançado';

interface User {
  id: number;
  full_name: string;
  email: string;
  streak_count: number;
  daily_challenges_completed: number;
}

interface HiddenMeta {
  index: number;
  word: string;
  tip_translation: string;
  tip_letter: string;
}

interface PhraseData {
  original_text: string;
  translated_text: string;
  masked_text: string;
  hidden_indices: number[];
  hidden_meta?: HiddenMeta[];
}

export default function Home() {
  // --- ESTADOS GLOBAIS ---
  const [currentScreen, setCurrentScreen] = useState<Screen>('AUTH');
  const [authMode, setAuthMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [user, setUser] = useState<User | null>(null);
  
  // Auth Inputs
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");

  // Configuração do Treino
  const [selectedLang, setSelectedLang] = useState('Inglês');
  const [customLang, setCustomLang] = useState("");
  const [topic, setTopic] = useState("");
  const [gamePhrases, setGamePhrases] = useState<PhraseData[]>([]);
  const [currentPhraseIndex, setCurrentPhraseIndex] = useState(0);
  const [revealedIndices, setRevealedIndices] = useState<number[]>([]);
  const [gameWon, setGameWon] = useState(false);

  // Interface (Loading, Dicas, Toast)
  const [isLoading, setIsLoading] = useState(false);
  const [loadingText, setLoadingText] = useState("Carregando...");
  const [hintCount, setHintCount] = useState(3);
  const [hintLevel, setHintLevel] = useState(0);
  const [toast, setToast] = useState<{msg: string, type: 'error'|'success'|'warning'}|null>(null);
  
  // Áudio
  const [isRecording, setIsRecording] = useState(false);
  const [topicStatus, setTopicStatus] = useState("Segure para falar");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startTimeRef = useRef(0);

  // --- HELPERS ---
  const showToast = (msg: string, type: 'error'|'success'|'warning') => {
    setToast({ msg, type }); 
    setTimeout(() => setToast(null), 4000);
  };

  // --- API: AUTH ---
  const handleAuth = async (mode: 'LOGIN' | 'REGISTER') => {
    // Validação
    if(!email || !password) return showToast("Preencha todos os campos", "error");
    if(mode === 'REGISTER' && !name) return showToast("Digite seu nome", "error");

    setIsLoading(true); setLoadingText(mode === 'LOGIN' ? "Entrando..." : "Criando conta...");
    
    const endpoint = mode === 'LOGIN' ? '/login' : '/register';
    const payload = mode === 'LOGIN' ? { email, password } : { email, password, full_name: name };
    
    try {
        const res = await fetch(`http://localhost:8000/api/v1/auth${endpoint}`, {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(payload)
        });
        
        if(!res.ok) {
            const err = await res.json();
            throw new Error(err.detail || "Erro na autenticação");
        }
        
        const data = await res.json();
        setUser(data);
        setCurrentScreen('DASHBOARD');
    } catch (e: any) { 
        showToast(e.message || "Erro de conexão", "error"); 
    }
    setIsLoading(false);
  };

  const saveProgress = async () => {
      if(!user) return;
      try {
          const res = await fetch(`http://localhost:8000/api/v1/auth/update-progress/${user.id}`, { method: 'POST' });
          const data = await res.json();
          
          if(data.status === 'level_up') {
              setUser(prev => prev ? {...prev, streak_count: data.streak, daily_challenges_completed: 0} : null);
              showToast("🔥 STREAK UP! Você ganhou um foguinho!", "success");
          } else {
              setUser(prev => prev ? {...prev, daily_challenges_completed: data.completed} : null);
          }
      } catch (e) { console.error(e); }
  };

  // --- API: GAME ---
  const generateGame = async (diff: Difficulty) => {
    const lang = selectedLang === "Outro" ? customLang : selectedLang;
    if(selectedLang === "Outro" && (!customLang || customLang.trim() === "")) {
        return showToast("Por favor, digite o idioma!", "warning");
    }

    setIsLoading(true); setLoadingText("Gerando missão com IA...");

    try {
        const res = await fetch('http://localhost:8000/api/v1/generate-challenge', {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
                target_language: lang, native_language: "Portuguese",
                topic: topic || "Conversação Geral", difficulty: diff
            })
        });
        const data = await res.json();
        if(data.phrases?.length) {
            let list = [...data.phrases];
            while(list.length < 10) list = [...list, ...data.phrases];
            setGamePhrases(list.slice(0, 10));
            setCurrentPhraseIndex(0); setRevealedIndices([]); setGameWon(false); setHintCount(3); setHintLevel(0);
            setIsLoading(false); setCurrentScreen('GAME');
        } else { throw new Error(); }
    } catch { showToast("Erro na IA", "error"); setIsLoading(false); }
  };

  const transcribeAudio = async (blob: Blob) => {
      const fd = new FormData(); fd.append('file', blob, 'audio.webm');
      try {
          const res = await fetch('http://localhost:8000/api/v1/transcribe', { method: 'POST', body: fd });
          if(!res.ok) return null;
          return (await res.json()).text;
      } catch { return null; }
  };

  const validateSpeech = async (userText: string) => {
    const current = gamePhrases[currentPhraseIndex];
    try {
        const res = await fetch('http://localhost:8000/api/v1/validate-speech', {
            method: 'POST', headers: {'Content-Type':'application/json'},
            body: JSON.stringify({
                original_text: current.original_text, user_speech: userText, hidden_indices: current.hidden_indices
            })
        });
        return await res.json();
    } catch { return { is_correct: false }; }
  };

  // --- RECORDING ---
  const startRecording = () => {
    navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
      mediaRecorderRef.current = new MediaRecorder(stream);
      chunksRef.current = [];
      startTimeRef.current = Date.now();
      mediaRecorderRef.current.ondataavailable = e => chunksRef.current.push(e.data);
      mediaRecorderRef.current.start();
      setIsRecording(true);
      if(currentScreen === 'SETUP') setTopicStatus("Ouvindo...");
    }).catch(() => showToast("Microfone bloqueado", "error"));
  };

  const stopRecording = async (mode: 'TOPIC' | 'GAME') => {
      if(!mediaRecorderRef.current) return;
      if(Date.now() - startTimeRef.current < 1000) {
          mediaRecorderRef.current.stop(); setIsRecording(false);
          setTopicStatus("Segure para falar"); showToast("Segure o botão! ⏳", "warning"); return;
      }
      if(mode === 'TOPIC') setTopicStatus("Processando...");

      mediaRecorderRef.current.onstop = async () => {
          const blob = new Blob(chunksRef.current, {type: 'audio/webm'});
          const text = await transcribeAudio(blob);
          if(mode === 'TOPIC') {
              if(text) { setTopic(text); setTopicStatus("Processado!"); }
              else { setTopicStatus("Erro"); showToast("Não entendi", "error"); }
          } else {
              if(!text || text.length < 2) { showToast("Não ouvi...", "warning"); return; }
              const val = await validateSpeech(text);
              if(val.is_correct) {
                  setRevealedIndices(gamePhrases[currentPhraseIndex].hidden_indices);
                  setGameWon(true);
                  showToast(val.feedback || "Perfeito! 🎉", "success");
              } else { showToast(val.feedback || "Tente de novo", "error"); }
          }
      };
      mediaRecorderRef.current.stop(); setIsRecording(false);
  };

  // --- RENDERERS ---

  // 1. TELA DE LOGIN SLIDER (NOVA E FINAL)
  const renderAuth = () => (
    <div className="login-body-wrapper">
        <div className={`slider-container ${authMode === 'REGISTER' ? 'right-panel-active' : ''}`} id="container">
            
            {/* FORMULÁRIO DE REGISTRO (Sign Up) */}
            <div className="form-container sign-up-container">
                <div className="login-form">
                  <div style={{marginBottom: 20}}>
                        <img src="/logo/speakailogo.png" alt="Logo" width="50" onError={(e)=>{e.currentTarget.style.display='none'}}/>
                    </div>
                    <h1 className="login-h1">Criar Conta</h1>
                    <span className="login-span">Use seu email para registro</span>
                    <input className="login-input" type="text" placeholder="Nome" value={name} onChange={e=>setName(e.target.value)} />
                    <input className="login-input" type="email" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} />
                    <input className="login-input" type="password" placeholder="Senha" value={password} onChange={e=>setPassword(e.target.value)} />
                    <button className="login-btn" onClick={()=>handleAuth('REGISTER')}>Cadastrar</button>
                </div>
            </div>

            {/* FORMULÁRIO DE LOGIN (Sign In) */}
            <div className="form-container sign-in-container">
                <div className="login-form">
                    <div style={{marginBottom: 20}}>
                        <img src="/logo/speakailogo.png" alt="Logo" width="50" onError={(e)=>{e.currentTarget.style.display='none'}}/>
                    </div>
                    <h1 className="login-h1">Entrar</h1>
                    <span className="login-span">Use sua conta existente</span>
                    <input className="login-input" type="email" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} />
                    <input className="login-input" type="password" placeholder="Senha" value={password} onChange={e=>setPassword(e.target.value)} />
                    <a className="login-a" href="#">Esqueceu sua senha?</a>
                    <button className="login-btn" onClick={()=>handleAuth('LOGIN')}>Entrar</button>
                </div>
            </div>

            {/* OVERLAY DESLIZANTE */}
            <div className="overlay-container">
                <div className="overlay">
                    <div className="overlay-panel overlay-left">
                        <h1 className="login-h1" style={{color: 'white'}}>Bem-vindo de volta!</h1>
                        <p className="login-p" style={{color: 'white'}}>Para se manter conectado conosco, faça login com suas informações pessoais</p>
                        <button className="login-btn ghost" onClick={()=>setAuthMode('LOGIN')}>Entrar</button>
                    </div>
                    <div className="overlay-panel overlay-right">
                        <h1 className="login-h1" style={{color: 'white'}}>Olá, Visitante!</h1>
                        <p className="login-p" style={{color: 'white'}}>Insira seus dados pessoais e comece sua jornada no SpeakAI</p>
                        <button className="login-btn ghost" onClick={()=>setAuthMode('REGISTER')}>Cadastrar</button>
                    </div>
                </div>
            </div>
        </div>
    </div>
  );

  // 2. DASHBOARD (Mantém estilo App)
  const renderDashboard = () => (
      <div className="phone-frame animate-fade-in" style={{background: '#f8fafc'}}>
          <div style={{padding: '30px 25px', display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
              <div>
                  <h2 style={{fontSize: '1.5rem', margin: 0, color: '#1e293b'}}>Olá, {user?.full_name.split(' ')[0]}!</h2>
                  <p style={{opacity: 0.8, margin: 0, color: '#64748b'}}>Vamos treinar?</p>
              </div>
              <div className="streak-badge" style={{color: '#1e293b', border:'1px solid #e2e8f0', background:'white'}}>
                  <span>🔥</span> {user?.streak_count}
              </div>
          </div>
          <div className="screen-content">
             <div className="challenge-card" style={{background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)', color: 'white', border: 'none', marginBottom: 25}}>
                 <h3 style={{fontSize: '1.2rem', marginBottom: 10}}>Meta Diária</h3>
                 <p style={{opacity: 0.9, fontSize: '0.9rem'}}>Complete 10 frases para manter o fogo!</p>
                 <div style={{height: 10, background: 'rgba(255,255,255,0.2)', borderRadius: 5, overflow:'hidden', marginTop:15}}>
                     <div style={{height:'100%', width: `${Math.min((user?.daily_challenges_completed || 0) * 10, 100)}%`, background: '#10b981', transition: '0.5s'}}></div>
                 </div>
                 <p style={{textAlign: 'right', fontSize: '0.9rem', marginTop: 10}}>{user?.daily_challenges_completed}/10</p>
             </div>
             <button className="btn-primary" onClick={()=>setCurrentScreen('SETUP')}>INICIAR NOVO TREINO 🚀</button>
          </div>
      </div>
  );

  // 3. SETUP
  const renderSetup = () => (
      <div className="phone-frame animate-fade-in" style={{background: '#f8fafc'}}>
         <div style={{padding: 25, color: '#1e293b'}}>
             <i className="ph-bold ph-arrow-left" style={{fontSize: '1.8rem', cursor: 'pointer'}} onClick={()=>setCurrentScreen('DASHBOARD')}></i>
             <h1 style={{marginTop: 20}}>Configurar</h1>
         </div>
         <div className="screen-content">
            <label style={{color:'#1e293b', fontWeight:700, marginBottom:10}}>Idioma:</label>
            <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:10}}>
                {['Inglês', 'Espanhol', 'Francês', 'Alemão'].map(l => (
                    <div key={l} className={`card-option ${selectedLang===l?'selected':''}`} style={{color:'#1e293b', background:'white', borderColor:'#e2e8f0'}} onClick={()=>{setSelectedLang(l); setCustomLang("");}}>{l}</div>
                ))}
                <div className={`card-option ${selectedLang==='Outro'?'selected':''}`} style={{color:'#1e293b', background:'white', borderColor:'#e2e8f0'}} onClick={()=>setSelectedLang('Outro')}>Outro ✏️</div>
            </div>
            {selectedLang === 'Outro' && <input className="modern-input" style={{marginTop:10, color:'#1e293b', background:'white', borderColor:'#e2e8f0'}} placeholder="Digite o idioma..." value={customLang} onChange={e=>setCustomLang(e.target.value)} />}
            
            <label style={{color:'#1e293b', fontWeight:700, marginTop:25, marginBottom:10}}>Tópico:</label>
            <div style={{display: 'flex', gap: 10, alignItems: 'center'}}>
                <input className="modern-input" style={{marginBottom:0, flex:1, color:'#1e293b', background:'white', borderColor:'#e2e8f0'}} value={topic} onChange={e=>setTopic(e.target.value)} placeholder="Ex: Viagem..." />
                <button className={`mic-btn ${isRecording?'recording':''}`} style={{width:60, height:60}} onMouseDown={startRecording} onMouseUp={()=>stopRecording('TOPIC')}><i className="ph-fill ph-microphone"></i></button>
            </div>
            <p style={{color:'#64748b', fontSize:'0.9rem', textAlign:'right', marginTop:5}}>{topicStatus}</p>

            <label style={{color:'#1e293b', fontWeight:700, marginTop:25, marginBottom:10}}>Dificuldade:</label>
            {['Iniciante', 'Intermediário', 'Avançado'].map(l => (
                <div key={l} className="card-option" style={{color:'#1e293b', background:'white', borderColor:'#e2e8f0'}} onClick={()=>generateGame(l as Difficulty)}>{l}</div>
            ))}
         </div>
      </div>
  );

  // 4. GAME
  const renderGame = () => {
      const currentPhrase = gamePhrases[currentPhraseIndex];
      if (!currentPhrase) return <div>Carregando...</div>;

      return (
        <div className="phone-frame animate-fade-in" style={{background: '#f8fafc'}}>
            <div style={{textAlign: 'center', padding: '25px 0 10px 0', color: '#1e293b'}}>
                <span style={{background:'#e0e7ff', color:'#6366f1', padding:'5px 15px', borderRadius:20, fontSize:'0.9rem', fontWeight:700}}>
                    {currentPhraseIndex + 1} / 10
                </span>
            </div>
            <div className="screen-content">
                <div className="glass-card" style={{textAlign:'center', background:'white', border:'1px solid #e2e8f0', color:'#1e293b'}}>
                    <p style={{color: gameWon ? '#10b981' : '#64748b', fontWeight:700, marginBottom:10}}>
                        {gameWon ? "ACERTOU! 🎉" : "TRADUZA:"}
                    </p>
                    <h2 style={{fontSize: '1.4rem', marginBottom: '1.5rem'}}>"{currentPhrase.translated_text}"</h2>
                    <div style={{display:'flex', flexWrap:'wrap', gap:5, justifyContent:'center'}}>
                        {currentPhrase.original_text.split(" ").map((word, idx) => {
                            const isHidden = currentPhrase.hidden_indices.includes(idx);
                            const isRevealed = !isHidden || revealedIndices.includes(idx);
                            return <span key={idx} className={`word-slot ${isRevealed?'revealed':''}`} style={{background: isRevealed?'#10b981':'#e2e8f0', color: isRevealed?'white':'transparent'}}>{word}</span>;
                        })}
                    </div>
                </div>
                <div style={{flex: 1}}></div>
                <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', paddingBottom:20}}>
                    {gameWon ? (
                        <button className="btn-primary" onClick={()=>{
                            if(currentPhraseIndex + 1 < 10) {
                                setCurrentPhraseIndex(p=>p+1); setGameWon(false); setRevealedIndices([]); setHintCount(3); setHintLevel(0);
                            } else {
                                saveProgress(); showToast("Treino Finalizado! 🔥", "success");
                                setTimeout(()=>setCurrentScreen('DASHBOARD'), 2500);
                            }
                        }}>Próxima <i className="ph-bold ph-arrow-right"></i></button>
                    ) : (
                        <>
                            <div style={{color:'#64748b', cursor:'pointer', background:'white', padding:'10px 15px', borderRadius:20, border:'1px solid #e2e8f0'}} onClick={()=>{
                                if(hintCount<=0) return showToast("Sem dicas!", "error");
                                const nextHidden = currentPhrase.hidden_indices.find(i => !revealedIndices.includes(i));
                                if(nextHidden === undefined) return;
                                const meta = currentPhrase.hidden_meta?.find(m => m.index === nextHidden);
                                if(hintLevel === 0) {
                                    const letra = meta?.tip_letter ? meta.tip_letter.toUpperCase() : '?';
                                    showToast(`💡 Começa com '${letra}'`, "warning"); setHintLevel(1);
                                } else if(hintLevel === 1) {
                                    const trad = meta?.tip_translation || "...";
                                    showToast(`💡 Significa "${trad}"`, "warning"); setHintLevel(2);
                                } else {
                                    setRevealedIndices(p=>[...p, nextHidden]); setHintCount(h=>h-1); setHintLevel(0);
                                }
                            }}>💡 Dica ({hintCount})</div>
                            
                            <button className={`mic-btn ${isRecording?'recording':''}`} onMouseDown={startRecording} onMouseUp={()=>stopRecording('GAME')}><i className="ph-fill ph-microphone"></i></button>
                            <div style={{width: 80}}></div>
                        </>
                    )}
                </div>
            </div>
        </div>
      );
  };

  return (
    <>
        {currentScreen === 'AUTH' && renderAuth()}
        {currentScreen === 'DASHBOARD' && renderDashboard()}
        {currentScreen === 'SETUP' && renderSetup()}
        {currentScreen === 'GAME' && renderGame()}

        {isLoading && <div className="loading-overlay"><div className="dot active pulse-big" style={{background:'white'}}></div><p style={{marginTop:20, fontWeight:700}}>{loadingText}</p></div>}
        {toast && <div className="toast-container"><div className={`toast-msg toast-${toast.type}`}>{toast.msg}</div></div>}
    </>
  );
}