"""Browser regression checks: python3 .lovable/checks/atendimento-install.py.
No credentials or live data writes; install events are simulated.
"""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

OUT = Path('/tmp/browser/atendimento-install')
OUT.mkdir(parents=True, exist_ok=True)

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for width, height in [(411, 710), (1280, 1800)]:
            page = await browser.new_page(viewport={'width': width, 'height': height})
            page.on('pageerror', lambda e: print('PAGEERROR:', e))
            page.on('console', lambda m: m.type == 'error' and print('CONSOLE ERROR:', m.text))
            try:
                await page.goto('http://localhost:8080/atendimento', wait_until='domcontentloaded')
                await expect(page.get_by_role('heading', name='Atendimento ThéoGestão', exact=True)).to_be_visible()
                assert page.url.endswith('/atendimento/')
                await expect(page.locator('link[rel="manifest"]')).to_have_attribute('href', '/manifest-atendimento.json')
                assert await page.title() == 'Atendimento ThéoGestão'
                manifest = await page.evaluate("fetch('/manifest-atendimento.json').then(r => r.json())")
                assert manifest['name'] == 'Atendimento ThéoGestão'
                assert manifest['id'] == manifest['start_url'] == manifest['scope'] == '/atendimento/'
                assert '#' not in manifest['start_url']
                assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                await page.get_by_role('button', name='Instalar atendimento', exact=True).click()
                await expect(page.get_by_role('dialog')).to_be_visible()
                await expect(page.get_by_text('No iPhone:', exact=True)).to_be_visible()
                await expect(page.get_by_role('dialog')).to_have_css('opacity', '1')
                await page.screenshot(path=str(OUT / f'guia-{width}.png'))
                await page.keyboard.press('Escape')
                await expect(page.get_by_role('dialog')).not_to_be_visible()
                prevented = await page.evaluate('''() => {
                    window.testPrompts = 0;
                    const event = new Event('beforeinstallprompt', { cancelable: true });
                    event.prompt = async () => { window.testPrompts++; };
                    event.userChoice = Promise.resolve({outcome: 'dismissed'});
                    return !window.dispatchEvent(event);
                }''')
                assert prevented
                assert await page.evaluate('window.testPrompts') == 0
                await page.get_by_role('button', name='Instalar atendimento', exact=True).click()
                await expect(page.get_by_role('button', name='Instalar atendimento', exact=True)).to_be_enabled()
                assert await page.evaluate('window.testPrompts') == 1
                await page.evaluate("window.dispatchEvent(new Event('appinstalled'))")
                await expect(page.get_by_role('button', name='Instalar atendimento', exact=True)).not_to_be_visible()
                await page.screenshot(path=str(OUT / f'atendimento-{width}.png'))
                # A private room URL must use the same non-secret manifest.
                await page.goto('http://localhost:8080/atendimento/sala#invalid', wait_until='domcontentloaded')
                await expect(page.get_by_role('alert').filter(has_text='Link de atendimento inválido ou revogado.')).to_be_visible()
                await expect(page.locator('link[rel="manifest"]')).to_have_attribute('href', '/manifest-atendimento.json')
                # Route changes restore the management identity, without reloading.
                await page.evaluate("history.pushState({}, '', '/'); window.dispatchEvent(new PopStateEvent('popstate'))")
                await expect(page.locator('link[rel="manifest"]')).to_have_attribute('href', '/manifest.json')
                assert await page.title() == 'TG - Controle de Validades'
                await page.evaluate("history.pushState({}, '', '/atendimento/'); window.dispatchEvent(new PopStateEvent('popstate'))")
                await expect(page.get_by_role('heading', name='Atendimento ThéoGestão', exact=True)).to_be_visible()
                await expect(page.locator('link[rel="manifest"]')).to_have_attribute('href', '/manifest-atendimento.json')
                print(f'OK {width}px: manifesto exclusivo, guia, instalação voluntária, sala e identidade da gestão')
            except Exception:
                print('FAILED', page.url)
                print(await page.locator('body').aria_snapshot())
                await page.screenshot(path=str(OUT / 'failure.png'))
                raise
            finally:
                await page.close()
        await browser.close()

asyncio.run(main())