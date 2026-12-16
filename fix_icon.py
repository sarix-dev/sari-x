from PIL import Image, ImageChops
import glob, os

src = os.path.expanduser("~/storage/downloads/1797187196131.png")
im = Image.open(src).convert("RGBA")

# قص الفراغات أو الحواف المحيطة بالصورة تلقائياً
bg = Image.new("RGBA", im.size, im.getpixel((0, 0)))
diff = ImageChops.difference(im, bg).convert("RGB")
bbox = diff.getbbox()
cropped = im.crop(bbox) if bbox else im

# تحويلها إلى مربع متوازن
side = max(cropped.size)
square = Image.new("RGBA", (side, side), (0, 0, 0, 0))
square.paste(cropped, ((side - cropped.width) // 2, (side - cropped.height) // 2))

targets = glob.glob("android/app/src/main/res/mipmap-*/ic_launcher*.png") +           glob.glob("public/android-icons/mipmap-*/ic_launcher*.png") +           ["public/android-icons/playstore-icon-512x512.png"]

updated = 0
for t in targets:
    if os.path.exists(t):
        with Image.open(t) as old:
            sz = old.size
        square.resize(sz, Image.Resampling.LANCZOS).save(t, "PNG")
        updated += 1
        print("OK:", t, sz)

print("Total updated:", updated)
