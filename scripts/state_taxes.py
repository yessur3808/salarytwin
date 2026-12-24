"""Build 2025 state estimates. Python 3.12, policyengine-us==2.247.2."""
import json
from pathlib import Path
import numpy as np
import us
from policyengine_us import Simulation

states = {s.abbr: s.name for s in us.states.STATES}
states['DC']='District of Columbia'
assert len(states)==51
pay=np.r_[0:100000:500,100000:300000:1000,300000:1000000:5000,1000000:5000000:50000,5000000:30000001:250000]
n=len(states)*len(pay)
sim=Simulation(situation={
    'people':{'p':{'age':{2025:35},'employment_income':{2025:0}}},
    'households':{'h':{'members':['p'],'state_code':{2025:'CA'}}},
    'axes':[[{'name':'employment_income','period':2025,'min':0,'max':n-1,'count':n}]]
})
codes = np.repeat(list(states),len(pay))
sim.set_input('employment_income',2025,np.tile(pay,len(states)))
sim.set_input('state_code',2025,codes)
assert np.array_equal(sim.calculate('state_code',2025).decode_to_str(), codes)
def values(name):
    result = np.array(sim.calculate(name,2025),dtype=float).reshape(len(states),-1)
    assert np.isfinite(result).all()
    return result
income = values('state_income_tax_before_refundable_credits')
payroll = values('employee_state_payroll_tax')

# Omit intermediate observations if interpolating reproduces them to within 25 cents.
def compress(y):
    def sample(left,right):
        if right-left>1:
            predicted=np.interp(pay[left:right],pay[[left,right]],y[[left,right]])
            errors=abs(y[left:right]-predicted)
            if errors.max()>.25:
                mid=left+int(errors.argmax())
                return sample(left,mid)+sample(mid,right)
        return [[int(pay[left]),round(float(y[left]),2)]]
    return sample(0,len(pay)-1)+[[int(pay[-1]),round(float(y[-1]),2)]]

output={}
for i,(code,name) in enumerate(states.items()):
    a,b=income[i],payroll[i]
    print(code, name, round(a[200],2), round(b[200],2),round(a.min(),2),round(b.min(),2),round(np.max(np.diff(a+b)/np.diff(pay)),2))
    output[code]=dict(name=name,income=compress(a),payroll=compress(b))
Path('src/data/us.json').write_text(json.dumps(output,indent=None,separators=(',',':'))+'\n')
