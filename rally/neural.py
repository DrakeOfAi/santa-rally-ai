"""Small, deterministic, CPU-only regressors. Fit scaling on the inner train slice."""
import numpy as np
import torch
from torch import nn

torch.set_num_threads(1)
torch.use_deterministic_algorithms(True)


def mlp(x,y,queries):
    # Trailing validation targets never influence gradients or scaling parameters.
    cut=len(y)-max(1,len(y)//5)
    train=x[:cut]
    mu=train.mean(0)
    sd=train.std(0)
    sd[sd<1e-8]=1
    ym,ys=y[:cut].mean(),max(y[:cut].std(),1e-6)
    tensor=lambda a:torch.as_tensor(a,dtype=torch.float32)
    z=tensor((x-mu)/sd)
    t=tensor((y-ym)/ys).reshape(-1,1)
    torch.manual_seed(202612)
    model=nn.Sequential(nn.Linear(x.shape[1],4),nn.Tanh(),nn.Linear(4,1))
    loss=nn.MSELoss()
    opt=torch.optim.Adam(model.parameters(),lr=.01,weight_decay=.005)
    history=[]
    best=float('inf')
    for epoch in range(1,121):
        opt.zero_grad(set_to_none=True)
        train_loss=loss(model(z[:cut]),t[:cut])
        train_loss.backward()
        # Measure before clipping, including bias terms.
        norms=[float(torch.sqrt(sum(p.grad.square().sum() for p in layer.parameters()))) for layer in (model[0],model[2])]
        norm=float(nn.utils.clip_grad_norm_(model.parameters(),5.,error_if_nonfinite=True))
        opt.step()
        with torch.no_grad():
            tr=float(loss(model(z[:cut]),t[:cut]))
            val=float(loss(model(z[cut:]),t[cut:]))
        if not np.isfinite(val):
            raise ArithmeticError('Non-finite MLP loss')
        history.append([tr,val,norm,*norms])
        if val<best-1e-6:
            best,best_epoch=val,epoch
            weights={k:v.detach().clone() for k,v in model.state_dict().items()}
        if epoch-best_epoch>=12:
            break
    model.load_state_dict(weights)
    with torch.no_grad():
        out=model(tensor((queries-mu)/sd)).numpy().ravel()*ys+ym
    h=np.array(history)
    return out,dict(train=cut,val=len(y)-cut,best=best_epoch,curve=history,
                    clipped=int(sum(h[:,2]>5)),tiny=int(sum(h[:,2]<1e-6)),
                    gap=bool(h[-1,1]>best+1e-5 and h[-1,0]<h[best_epoch-1,0]))
