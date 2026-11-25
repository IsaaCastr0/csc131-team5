"""Record a ~70 s walkthrough of HealthTrack's mobile view.

Needs the dev server running (npx expo start --web --port 8081) or pass a URL.
Usage: python3 scripts/record-demo.py [base_url] [out_dir]
Produces <out_dir>/healthtrack-demo.webm (convert with ffmpeg if you want mp4).
"""

import shutil
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8081"
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "recordings").resolve()
W, H = 1280, 800


def pause(s):
    time.sleep(s)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    tmp = OUT / "_raw"
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        ctx = browser.new_context(viewport={"width": W, "height": H}, record_video_dir=str(tmp), record_video_size={"width": W, "height": H})
        page = ctx.new_page()

        def click(sel, wait=0.9, optional=False):
            try:
                page.locator(sel).first.click(timeout=8000)
            except Exception:
                page.screenshot(path=str(OUT / "failed-step.png"))
                print("could not click", sel)
            pause(wait)

        # Onboarding
        page.goto(f"{BASE}/?fresh")
        pause(3)
        click("[aria-label='Get started']", 1)
        page.locator("input[placeholder='First name']").fill("Alex")
        pause(0.8)
        click("[aria-label='Continue']", 1)
        click("text=Get faster", 0.8)
        click("[aria-label='Continue']", 1.2)
        click("[aria-label='Continue']", 1)
        click("text=About 20 min", 0.5)
        click("text=8–10 min", 0.8)
        click("[aria-label='Continue']", 3)

        # The full app with sample data
        page.goto(f"{BASE}/?demo")
        pause(3.2)
        click("[aria-label$=' miles']", 3.2)
        page.keyboard.press('Escape')
        pause(1)
        click("[aria-label='12 runs'], [aria-label$=' runs']", 3)
        page.keyboard.press('Escape')
        pause(1)
        page.mouse.move(640, 500)
        for _ in range(6):
            page.mouse.wheel(0, 120)
            pause(0.12)
        pause(1.5)
        for _ in range(6):
            page.mouse.wheel(0, -120)
            pause(0.08)
        pause(0.6)

        # Plan tab
        click("a[href='/plan']", 1.6)
        page.mouse.move(640, 500)
        for _ in range(8):
            page.mouse.wheel(0, 130)
            pause(0.12)
        pause(1)
        click("text=6 × 800 m", 2.8)
        page.keyboard.press('Escape')
        pause(0.8)
        click("a[href='/']", 1.4)

        # Warm up, then run with demo GPS
        click("text=Start today’s run", 1.8)
        click("text=Warm up first", 3.5)
        click("text=Skip all", 1.2)
        click("text=Demo GPS", 0.5, optional=True)
        click("[aria-label='Start run']", 4.2)
        click("text=Ghost", 2.4)
        click("text=Start 7-day free trial", 1.6)
        click("[aria-label='Done']", 9)
        click("[aria-label='Pause']", 1.2)
        try:
            box = page.locator("[aria-label='Hold to finish']").first.bounding_box(timeout=4000)
            page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            page.mouse.down()
            pause(1.3)
            page.mouse.up()
        except Exception:
            print("could not hold finish")
        pause(2.5)

        # Summary
        click("text=Comfortable", 2.8)
        page.mouse.move(640, 500)
        for _ in range(7):
            page.mouse.wheel(0, 120)
            pause(0.14)
        pause(2)
        for _ in range(7):
            page.mouse.wheel(0, -160)
            pause(0.06)
        pause(0.5)
        click("text=Share", 3.2)
        page.keyboard.press('Escape')
        pause(1)

        # Website view
        click("text=Website", 1)
        click("text=Done", 3.5)
        click("text=Mobile", 1.5)

        video = page.video.path()
        ctx.close()
        browser.close()
    dest = OUT / "healthtrack-demo.webm"
    shutil.move(video, dest)
    shutil.rmtree(tmp, ignore_errors=True)
    print(dest)


if __name__ == "__main__":
    main()
