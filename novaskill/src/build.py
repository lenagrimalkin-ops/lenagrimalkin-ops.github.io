"""Встраивает шрифт Golos Text (OFL) в страницу: python3 build.py"""
import base64,pathlib
d=pathlib.Path(__file__).parent/'fonts/node_modules/@fontsource-variable/golos-text/files'
css=''
for n,u in (('latin','U+20-7E,U+A0-FF,U+2013-2014,U+2018-201E,U+2026,U+2212'),('cyrillic','U+301,U+401-45F,U+490-491,U+2116')):
    b=base64.b64encode((d/f'golos-text-{n}-wght-normal.woff2').read_bytes()).decode()
    css+="@font-face{font-family:Golos;font-weight:400 900;font-display:swap;src:url(data:font/woff2;base64,%s) format('woff2');unicode-range:%s}\n"%(b,u)
r=pathlib.Path(__file__).parent
(r/'site/index.html').write_text((r/'template.html').read_text().replace('/*FONTS*/',css))
