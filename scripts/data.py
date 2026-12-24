"""Rebuild 2025 salary curves with the standard Python library. Pass an optional cache directory."""
import json
import sys
from pathlib import Path
from urllib.request import urlopen

out = Path('src/data')
cache = Path(sys.argv[1]) if len(sys.argv)>1 else None
dataset = 'https://api.db.nomics.world/v22/series/OECD/DSD_TAX_WAGES_DECOMP@DF_TW_DECOMP/'

def read(key, url):
    if cache and (cache / (key+'.json')).exists():
        return json.loads((cache/(key+'.json')).read_text())
    with urlopen(url, timeout=150) as response:
        data=json.load(response)
    return data['series']['docs'] if url.startswith(dataset) else data

def series(name, code, offset=0):
    url=dataset+code+f'?observations=1&limit=1000&offset={offset}'
    for doc in read(name, url):
        dim=doc['dimensions']
        assert dim['HOUSEHOLD_TYPE']=='S_C0' and dim['UNIT_MEASURE']=='XDC'
        yield (dim['REF_AREA'],int(dim['INCOME_PRINCIPAL'][2:]),doc['value'][doc['period'].index('2025')])

curves = {country:dict(wage=wage, net=[None]*201)
          for country, _, wage in series('gross','.GWE.XDC.S_C0.AW100._Z.A')}
for i in range(8):
    for country, pct, net in series(f'n{i}', '.NWE.XDC.S_C0.._Z.A', 1000*i):
        if 50 <= pct <= 250:
            curves[country]['net'][pct-50] = round(net, 2)
assert len(curves)==38
for table in curves.values():
    for i,net in enumerate(table['net']):
        assert net and 0 < net <= table['wage']*(50+i)/100+0.01
(out/'oecd.json').write_text('{\n'+',\n'.join(f'  "{k}": '+json.dumps(v) for k,v in curves.items())+'\n}\n')
fx = read('fx','https://api.frankfurter.dev/v2/rates?base=EUR')
needed = set('AED AUD CAD CHF CLP COP CRC CZK DKK GBP HKD HUF ILS ISK JPY KRW MXN NOK NZD PLN SEK SGD TRY USD'.split())
needed.update(json.loads((out/'manual.json').read_text()).values())
needed.discard('EUR')
rates = {r['quote']:{'date':r['date'],'rate':r['rate']} for r in fx if r['quote'] in needed}
assert rates.keys()==needed
(out/'rates.json').write_text(json.dumps(rates,indent=2)+'\n')
