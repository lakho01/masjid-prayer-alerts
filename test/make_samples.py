# sample timetables covering common timetable layouts
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4,landscape
import datetime as D
def hm(m,z=False,ap=False):
    h,mi=divmod(m,60); 
    if ap: return f"{(h-1)%12+1}:{mi:02d} {'AM' if h<12 else 'PM'}"
    return f"{h:02d}:{mi:02d}" if z else f"{(h-1)%12+1}:{mi:02d}"
def day(i): return dict(f=393-i//4,s=498-i//3,d=732+i//4,a=829+i*5//4,m=965+i*3//2,i=1040+i*5//4)
def draw(c,x,y,s,f=9): c.setFont("Helvetica",f); c.drawCentredString(x,y,s)
W=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]
def table(c,x0,y0,date,n,cols,head,sub,ditto,dayname=True,hij=12,step=34,z=False,ap=False,f=9):
    xs=[x0+i*step for i in range(3+len(cols))]
    for (a,b,t) in head: draw(c,(xs[3+a]+xs[3+b])/2,y0+26,t,f)
    for i,t in enumerate(sub): draw(c,xs[3+i],y0+13,t,f-2)
    draw(c,xs[1],y0+13,"Date",f-2);draw(c,xs[2],y0+13,"Rajab",f-2)
    last={}
    for k in range(n):
        dt=date+D.timedelta(k);y=y0-k*15;v=day(k)
        draw(c,xs[0],y,W[dt.weekday()],f);draw(c,xs[1],y,str(dt.day),f);draw(c,xs[2],y,str((hij+k-1)%30+1),f)
        for i,col in enumerate(cols):
            t=col(v,k)
            s=hm(t,z,ap)
            if last.get(i)==s and ditto is not None and i in ditto[0]: s=ditto[1]
            else: last[i]=s
            if s: draw(c,xs[3+i],y,s,f)
b=lambda k:(lambda v,i:v[k])
j=lambda m,m2=None:(lambda v,i:m if i<16 or m2 is None else m2)
full=[b('f'),j(420,415),b('s'),b('d'),j(765),b('a'),j(855,870),b('m'),b('i'),j(1080,1095)]
H=[(0,1,"Fajr"),(2,2,"Sunrise"),(3,4,"Dhuhr"),(5,6,"Asr"),(7,7,"Maghrib"),(8,9,"Isha")]
S=["Start","Jama'at","","Start","Jama'at","Start","Jama'at","","Start","Jama'at"]
jc=[1,4,6,9]
def pdf(n,size,fn):
    c=canvas.Canvas(f"pdf/{n}.pdf",pagesize=size);fn(c);c.save()
Dt=D.date
def A(c): draw(c,300,800,"Example Masjid Prayer Timetable January 2027",16);draw(c,300,780,"Rajab / Sha'ban 1448",10);table(c,50,720,Dt(2027,1,1),31,full,H,S,(jc,'"'));draw(c,300,220,"Jumu'ah: 1st Khutbah 12:30 PM, 2nd Khutbah 1:15 PM")
def B(c): draw(c,300,800,"January 2027",16);table(c,50,720,Dt(2027,1,1),31,full,H,["","Iqamah"]*0+S,(jc,''));draw(c,300,200,"Retreat Jan 24 at 5:00 to Jan 25 5:01")
def C(c):
    cols=[b('f'),b('s'),b('d'),b('a'),b('m'),b('i'),j(420),j(765),j(855),j(1080)]
    h=[(i,i,t) for i,t in enumerate(["Fajr","Sunrise","Zuhr","Asr","Maghrib","Isha","Fajr","Zuhr","Asr","Isha"])]
    draw(c,220,560,"January 2027",14);draw(c,620,560,"February 2027",14);draw(c,420,575,"Ramadan 1448 expected 8 February 2027")
    table(c,25,520,Dt(2027,1,1),31,cols,h,[""]*10,None,step=30,f=7);table(c,430,520,Dt(2027,2,1),28,cols,h,[""]*10,None,step=30,f=7)
def Dd(c): draw(c,300,800,"Ramadan 1448 timetable - February / March 2027",14);table(c,50,720,Dt(2027,2,8),30,full,H,S,None,hij=1)
def Ee(c): draw(c,300,800,"Timetable JANUARY 2027",14);table(c,40,720,Dt(2027,1,1),31,[b(k) for k in 'fsdami'],[(i,i,t) for i,t in enumerate(["Fajr","Shurooq","Dhuhr","Asr","Maghrib","Isha"])],[""]*6,None,step=58,ap=True)
def F(c): draw(c,300,800,"Prayer times January 2027",14);table(c,40,720,Dt(2027,1,1),31,[b(k) for k in 'fsdami'],[],[""]*6,None,step=58,z=True)
import os;os.makedirs("pdf",exist_ok=True)
L=landscape(A4)
for n,s,f in [("ditto",A4,A),("blanks",A4,B),("two-months",L,C),("ramadan",A4,Dd),("ampm",A4,Ee),("24h-no-headings",A4,F)]: pdf(n,s,f)
