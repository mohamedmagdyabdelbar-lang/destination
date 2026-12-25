#!/usr/bin/env python3
"""Stamp every build so a cached stylesheet can never shadow a new one."""
import re, time, sys

stamp = time.strftime("%Y-%m-%d %H:%M", time.gmtime(time.time() + 7*3600))
tag   = stamp.replace(" ", "-").replace(":", "")

h = open("index.html", encoding="utf-8").read()
h = re.sub(r'href="styles\.css(\?v=[^"]*)?"', 'href="styles.css?v=%s"' % tag, h)
h = re.sub(r'src="app\.js(\?v=[^"]*)?"',      'src="app.js?v=%s"' % tag, h)
open("index.html", "w", encoding="utf-8").write(h)

a = open("app.js", encoding="utf-8").read()
a = re.sub(r'var BUILD="[^"]*";', 'var BUILD="%s";' % stamp, a)
open("app.js", "w", encoding="utf-8").write(a)

s = open("sw.js", encoding="utf-8").read()
s = re.sub(r'var VERSION = "[^"]*";', 'var VERSION = "gvt-%s";' % tag, s)
s = re.sub(r'"\./styles\.css(\?v=[^"]*)?"', '"./styles.css?v=%s"' % tag, s)
s = re.sub(r'"\./app\.js(\?v=[^"]*)?"',      '"./app.js?v=%s"' % tag, s)
open("sw.js", "w", encoding="utf-8").write(s)

print("stamped", stamp, "->", tag)
