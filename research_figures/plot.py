from pathlib import Path
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.backends.backend_pdf import PdfPages
from sklearn.metrics import roc_curve, auc, confusion_matrix, accuracy_score, precision_score, recall_score, f1_score

out = Path(__file__).resolve().parent
df = pd.read_csv(out/"holdout_scores.csv")
y = df.actual.eq("attack")
pred = df.action.ne("allow")
blue, teal, gold = "#285682", "#158278", "#bb7625"
plt.rcParams.update({"font.size":11,"axes.spines.top":False,"axes.spines.right":False,"pdf.fonttype":42})
pdf = PdfPages(out/"SOVA-WAF research figures.pdf")
def page(name,title,caption):
    fig = plt.gcf()
    fig.suptitle(title,fontsize=18,fontweight="bold",y=.97)
    fig.text(.07,.035,caption,fontsize=10,color="#364657",va="bottom")
    fig.tight_layout(rect=(.035,.14,.98,.88),w_pad=3,h_pad=2)
    pdf.savefig(fig)
    fig.savefig(out/(name+".png"),dpi=300)
    plt.close(fig)

def bars(ax,labels,values,title,limit=1,fmt=".3f"):
    b=ax.barh(labels,values,color=blue,height=.55)
    ax.bar_label(b,fmt=lambda v:format(v,fmt),padding=3)
    ax.set_xlim(0,limit*1.22)
    ax.invert_yaxis()
    ax.set_title(title,loc="left")

fig,(a,b)=plt.subplots(1,2,figsize=(10,5))
cm=confusion_matrix(y,pred)
a.imshow(cm,cmap="Blues")
for (i,j),n in np.ndenumerate(cm):
    a.text(j,i,str(n),ha="center",va="center",fontsize=22,color="white" if n>100 else "black")
a.set(xticks=[0,1],xticklabels=["Allow","Detected"],yticks=[0,1],yticklabels=["Benign","Attack"],xlabel="Firewall decision",ylabel="Actual class")
metrics=[accuracy_score(y,pred),precision_score(y,pred),recall_score(y,pred),f1_score(y,pred),cm[0,0]/cm[0].sum()]
bars(b,["Accuracy","Precision","Recall","F1 score","Specificity"],metrics,"Operating-point metrics")
page("01_confusion_matrix","Detection on the frozen synthetic holdout","Detected = flag, challenge or block. Of 200 attacks, 172 were blocked, one was flagged and 27 were allowed.\nBalanced request sample. Behavioural weight = 0. Session-based detection was not evaluated.")

fig,(a,b)=plt.subplots(1,2,figsize=(10,5.5))
for col,label,color in [("fusion","Fusion",blue),("transformer","Transformer",teal),("forest","Isolation Forest",gold)]:
    x,t,_=roc_curve(y,df[col])
    a.step(x,t,where="post",label=f"{label}  {auc(x,t):.4f}",color=color)
a.plot([0,1],[0,1],"--",color="grey",lw=.7)
a.set(xlabel="False-positive rate",ylabel="True-positive rate",title="ROC curves and AUC")
a.legend(fontsize=9)
g=pred[y].groupby(df.family[y]).agg(["sum","size"])
bars(b,[f"{i} ({r['sum']}/{r['size']})" for i,r in g.iterrows()],g["sum"]/g["size"],"Recall by attack family",fmt=".2f")
page("02_holdout_breakdown","Detector ranking and family coverage","All curves use the same 400 requests. Hard-rule hits receive a fusion ranking score of 1.\nFamily labels show detected attacks / sampled attacks. Coverage is limited to families present in this holdout.")

fig,axes=plt.subplots(2,2,figsize=(11,8))
bars(axes[0,0],["Rules","Isolation Forest"],[.848,.197],"Test recall")
bars(axes[0,1],["Linear fusion","Transformer"],[.9925,.82],"Reported ROC AUC",fmt=".4f")
bars(axes[1,0],["Before","After"],[.63,.914],"Recall after expanding header scans")
bars(axes[1,1],["80 trees","300 trees"],[.12,.036],"Seed-to-seed AUC standard deviation",limit=.15)
page("03_report_experiments","Detection experiments in the project report","Source: Chapter 7, Tables 7.1 and 7.2. Each panel retains its original metric and experimental context.\nThe report also records a Transformer false-positive rate of 32.8% at a nominal 1% budget.")

fig,(a,b)=plt.subplots(1,2,figsize=(11,5.5))
pos=np.arange(4)
a.barh(pos-.19,[.489,.38,.131,0],.36,label="Project report",color=blue)
a.barh(pos+.19,[.56395,.06372,.37233,0],.36,label="Current registry",color=teal)
a.set(yticks=pos,yticklabels=["Rules","Isolation Forest","Transformer","Behavioural"],xlabel="Fusion weight",title="Detector contributions")
a.legend()
for i,(lo,hi) in enumerate([(.1,.1),(1.5,2.3),(5,10)]):
    b.plot([lo,hi],[i,i],"o-",color=blue)
    b.text(hi+.3,i,f"{lo:g}" if lo==hi else f"{lo:g}–{hi:g}",va="center")
b.set(yticks=range(3),yticklabels=["Isolation Forest","Logged rule path","Transformer"],ylim=(-.65,2.65),xlim=(0,12.5),xlabel="Reported latency (ms)",title="Timing on report hardware")
page("04_configuration_latency","Fusion settings and component latency","The timing panel shows Chapter 7 measurements. The report gives an 80 ms shared ML budget and over\n10,000 SQLite writes/s. Storage write throughput measures a different operation from HTTP inspection.")
pdf.close()
print(metrics,cm)

