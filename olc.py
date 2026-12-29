import json,sys,time,os,tarfile,csv,io,subprocess,wave
import numpy as np
from huggingface_hub import hf_hub_download,snapshot_download
T=os.cpu_count(); rng=np.random.default_rng(7)
def ulaw(b):
    u=~np.frombuffer(b,np.uint8)&255; e=(u>>4)&7; v=((((u&15).astype(np.int32)<<3)+132)<<e)-132; return np.where(u&128,-v,v).astype(np.float32)/32768 if False else np.where(u&128,v,-v).astype(np.float32)/32768
def yukselt(x8):
    from scipy.signal import resample_poly; return resample_poly(x8,2,1).astype(np.float32)
def telefon(x,sr):
    from scipy.signal import resample_poly,butter,sosfilt
    from math import gcd
    g=gcd(sr,8000); y=resample_poly(x,8000//g,sr//g); y=sosfilt(butter(4,[300,3400],'band',fs=8000,output='sos'),y); y=y/(np.abs(y).max()+1e-6)*.5
    y=y+rng.normal(0,np.sqrt((y**2).mean())/10**(20/20),len(y)); m=np.sign(y)*np.log1p(255*np.abs(np.clip(y,-1,1)))/np.log(256); m=np.round(m*127)/127
    return yukselt(np.sign(m)*((256**np.abs(m))-1)/255)
L=json.load(open('t/liste.json')); S={}
for l in L: S[l['dosya']]=yukselt(ulaw(open('t/'+l['dosya'],'rb').read()))
p=hf_hub_download('google/fleurs','data/tr_tr/test.tsv',repo_type='dataset'); a=hf_hub_download('google/fleurs','data/tr_tr/audio/test.tar.gz',repo_type='dataset')
R={r[1]:r[2] for r in csv.reader(open(p),delimiter='\t',quoting=csv.QUOTE_NONE)}; F=[]; gor=set()
import soundfile as sf
with tarfile.open(a) as t:
    for m in t:
        n=os.path.basename(m.name)
        if n in R and R[n] not in gor and len(F)<100:
            gor.add(R[n]); x,sr=sf.read(io.BytesIO(t.extractfile(m).read()),dtype='float32'); 
            if len(x)/sr>20: continue
            F.append({'dosya':n,'ref':R[n],'kos':'fleurs','kat':'fleurs','terim':[],'sayi':[]}); S[n]=telefon(x,sr)
json.dump(F,open('fleurs.json','w'),ensure_ascii=False)
OZ='Adisyon, barkod, karekod, QR menü, POS, router, server, IP, ping, backup, restore, sync, Wi-Fi, ethernet, modem, yazıcı, fiş, Yemeksepeti.'
def kos(ad,f):
    f(np.zeros(16000,np.float32)+rng.normal(0,.001,16000).astype(np.float32)); o={};k=[];s=[]
    for d,x in S.items():
        t=time.time(); o[d]=f(x); dt=time.time()-t; (k if d.endswith('.ul') else s).append((dt,len(x)/16000))
    q=lambda z:dict(p50=round(float(np.median([a for a,_ in z])),2),p90=round(float(np.percentile([a for a,_ in z],90)),2),rtf=round(sum(a for a,_ in z)/sum(b for _,b in z),2),ses=round(sum(b for _,b in z)/len(z),1))
    json.dump({'ad':ad,'metin':o,'kisa':q(k),'uzun':q(s)},open(f'sonuc-{ad}.json','w'),ensure_ascii=False); print(ad,q(k),q(s),flush=True); subprocess.run(['node','puanla.mjs',f'sonuc-{ad}.json'])
def ct2(yol,tip='int8'):
    from faster_whisper import WhisperModel; from faster_whisper.tokenizer import Tokenizer
    M=WhisperModel(yol,device='cpu',compute_type=tip,cpu_threads=T); tk=Tokenizer(M.hf_tokenizer,True,task='transcribe',language='tr')
    def yap(kirp=False,beam=1,ozel=False):
        P=list(tk.sot_sequence)+[tk.no_timestamps]
        if ozel: P=[tk.sot_prev]+tk.encode(' '+OZ)+P
        def f(x):
            n=int(len(x)/160)+1
            if kirp: x=np.concatenate([x,np.zeros(int(16000*1.5),np.float32)])
            fe=M.feature_extractor(x)[:, :] if False else M.feature_extractor(x)
            if kirp: fe=fe[:,:min(3000,max(300,n+140))]
            else:
                fe=fe[:,:3000]; fe=np.pad(fe,((0,0),(0,3000-fe.shape[1]))) if fe.shape[1]<3000 else fe
            enc=M.encode(np.ascontiguousarray(fe)) 
            r=M.model.generate(enc,[P],beam_size=beam,max_length=min(448,len(P)+int(len(x)/16000*14)+20),suppress_blank=True,repetition_penalty=1.0,no_repeat_ngram_size=0)[0]
            return tk.decode([t for t in r.sequences_ids[0] if t<tk.eot]).strip()
        return f
    return yap
def sherpa(d,on):
    import sherpa_onnx
    r=sherpa_onnx.OfflineRecognizer.from_whisper(encoder=f'{d}/{on}-encoder.int8.onnx',decoder=f'{d}/{on}-decoder.int8.onnx',tokens=f'{d}/{on}-tokens.txt',language='tr',task='transcribe',num_threads=T,tail_paddings=300)
    def f(x):
        s=r.create_stream(); s.accept_waveform(16000,x); r.decode_stream(s); return s.result.text.strip()
    return f
def dene(ad,g):
    try: kos(ad,g())
    except Exception as e: import traceback; traceback.print_exc(); print('HATA',ad,e,flush=True)
g=sys.argv[1]
if g=='hizli':
    subprocess.run('curl -sL https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-turbo.tar.bz2 | tar xj',shell=True,check=True)
    dene('eski-turbo',lambda:sherpa('sherpa-onnx-whisper-turbo','turbo'))
    fp=snapshot_download('darkem0/whisperturbo-fp',allow_patterns=['formats/ct2-int8/*','LICENSE*','NOTICE*'])+'/formats/ct2-int8'; y=ct2(fp)
    dene('fp-tam',lambda:y()); dene('fp-kirpik',lambda:y(True)); dene('fp-kirpik-beam5',lambda:y(True,5)); dene('fp-kirpik-sozluk',lambda:y(True,1,True)); dene('fp-tam-sozluk',lambda:y(False,1,True))
else:
    m=g
    if m=='eski-large':
        subprocess.run('curl -sL https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-large-v3.tar.bz2 | tar xj',shell=True,check=True); dene(m,lambda:sherpa('sherpa-onnx-whisper-large-v3','large-v3'))
    else:
        y=ct2(snapshot_download('turkish-sa-asr/'+m,allow_patterns=['ct2/*','LICENSE*'])+'/ct2'); dene(m+'-kirpik',lambda:y(True)); dene(m+'-tam',lambda:y())
