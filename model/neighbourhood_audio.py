import math, random, struct, wave
from pathlib import Path
rng=random.Random(1942)
rate=16000
duration=4.5
data=[]
steps=[.10,.51,.94,1.33,1.75,2.18,2.58,3.02,3.46,3.88]
for i in range(round(rate*duration)):
    t=i/rate
    sound=0.
    for j,start in enumerate(steps):
        d=t-start
        if 0<=d<.22:
            body=math.sin(2*math.pi*(57*d+18*d*d))*math.exp(-d*26)
            soil=(rng.random()*2-1)*math.exp(-d*34)
            sound+=(body*.58+soil*.42)*(.22+.55*math.sin(math.pi*(j+.6)/len(steps)))
    data.append(round(sound*14500))
with wave.open(str(Path('public/sounds/footsteps.wav')), 'w') as wav:
    wav.setparams((1,2,rate,0,'NONE','not compressed'))
    wav.writeframes(struct.pack('<'+'h'*len(data), *data))

# An original soundscape for the separately dated Katong recollection.
pieces=[]
for i in range(rate*7):
    t=i/rate
    swell=math.sin(math.pi*t/7)**2
    phase=2*math.pi*(67*t-1.6*t*t)
    drone=(math.sin(phase)+.45*math.sin(2*phase))*.16*swell*(.78+.22*math.sin(t*math.tau*13))
    envelope=math.sin(math.pi*max(0,min(1,(t-1)/5.7)))**1.5
    siren=.23*envelope*math.sin(math.tau*(472*t+17*math.sin(t*.74)))
    pieces.append(round((drone+siren)*13000))
with wave.open(str(Path('public/sounds/air-raid-memory.wav')), 'w') as wav:
    wav.setparams((1,2,rate,0,'NONE','not compressed'))
    wav.writeframes(struct.pack('<'+'h'*len(pieces),*pieces))
