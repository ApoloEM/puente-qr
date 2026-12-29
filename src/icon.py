from PIL import Image,ImageDraw
from pathlib import Path
im=Image.new("RGBA",(256,256))
d=ImageDraw.Draw(im)
d.rounded_rectangle((4,4,251,251),radius=59,fill="#007460")
d.rounded_rectangle((105,39,198,217),radius=22,outline="white",width=14)
d.rounded_rectangle((137,181,168,190),radius=4,fill="white")
d.rectangle((84,87,130,168),fill="#007460")
d.line([(43,127),(147,127)],fill="#A1FBE1",width=18)
d.line([(109,89),(147,127),(109,165)],fill="#A1FBE1",width=18,joint="curve")
im.save(Path(__file__).resolve().parents[1]/"app"/"Enviar.ico",sizes=[(x,x) for x in [16,20,24,32,40,48,64,128,256]])
