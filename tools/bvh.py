import numpy as np, glob, os
S=0.05644
def rot(ax,a):
    c,s=np.cos(a),np.sin(a);n=len(a);R=np.zeros((n,3,3));R[:]=np.eye(3)
    i,j={'X':(1,2),'Y':(2,0),'Z':(0,1)}[ax]
    R[:,i,i]=c;R[:,j,j]=c;R[:,i,j]=-s;R[:,j,i]=s
    return R
class Clip: pass
def load(name,step=4):
    d,f=name.split('_');p=glob.glob(os.environ.get('CMU_DATA','/home/claude/dl/cmu/data')+f'/{int(d):03d}/{name}.bvh')[0]
    L=open(p).read().split('\n');names=[];par=[];off=[];ch=[];stack=[];i=0
    while not L[i].startswith('MOTION'):
        w=L[i].split()
        if w and w[0] in('ROOT','JOINT','End'):
            names.append(w[1] if w[0]!='End' else names[-1]+'_end');par.append(stack[-1] if stack else -1);cur=len(names)-1;ch.append([]);off.append(None)
        elif w and w[0]=='{':stack.append(cur)
        elif w and w[0]=='}':stack.pop()
        elif w and w[0]=='OFFSET':off[cur]=[float(x) for x in w[1:4]]
        elif w and w[0]=='CHANNELS':ch[cur]=w[2:]
        i+=1
    data=np.array([[float(x) for x in l.split()] for l in L[i+3:] if l.strip()])
    data=np.concatenate([data[:1],data[1::step]])
    n=len(data);G=[];P=[];k=0
    for j in range(len(names)):
        R=np.tile(np.eye(3),(n,1,1));o=np.tile(np.array(off[j]),(n,1))
        for c in ch[j]:
            v=data[:,k];k+=1
            if c[1:]=='position':
                a='XYZ'.index(c[0]);o[:,a]=v if c[0] and j==0 else o[:,a]+v
            else:R=R@rot(c[0],np.radians(v))
        if par[j]<0:G.append(R);P.append(o)
        else:
            p=par[j];G.append(G[p]@R);P.append(P[p]+np.einsum('nij,nj->ni',G[p],o))
    c=Clip();c.names=names;c.par=par;c.R=np.stack(G,1);c.P=np.stack(P,1)*S;c.i={n:a for a,n in enumerate(names)};c.name=name
    c.T_R=c.R[0];c.T_P=c.P[0];c.R=c.R[1:];c.P=c.P[1:];c.n=n-1
    return c
