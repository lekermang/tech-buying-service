from playwright.sync_api import sync_playwright
from pathlib import Path
root=Path(__file__).resolve().parent
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    page=browser.new_page(viewport={"width":1440,"height":1080},device_scale_factor=1)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto('http://127.0.0.1:8768/docs/digital-redesign/preview.html')
    page.wait_for_selector('.sdx-grid .sdx-product')
    assert page.locator('.sdx-grid article').count()==27
    assert page.locator('.sdx-hero-image').evaluate('(img)=>img.complete && img.naturalWidth>0')
    page.screenshot(path=str(root/'desktop.png'),full_page=False)
    page.get_by_role('button',name='🇨🇦 Канада',exact=True).click()
    assert page.locator('.sdx-grid article').count()==5
    assert 'Канада' in page.locator('.sdx-catalog h2').inner_text()
    page.locator('.sdx-grid [data-product=CA10] .sdx-buy').click()
    assert page.locator('.sdx-dialog').is_visible()
    assert page.get_by_role('button',name='Продолжить к покупке').is_disabled()
    page.locator('.sdx-dialog input[type=checkbox]').check()
    page.get_by_role('button',name='Продолжить к покупке').click()
    assert page.locator('#demo-dialog').is_visible()
    assert page.evaluate('window.lastSelected.id')=='CA10'
    page.get_by_role('button',name='Закрыть',exact=True).click()
    page.get_by_role('button',name='Сбросить',exact=True).click()
    page.get_by_role('searchbox').fill('саудовская 100')
    assert page.locator('.sdx-grid article').count()==1
    page.get_by_role('searchbox').fill('no matching product')
    assert page.locator('.sdx-status').is_visible()
    page.get_by_role('button',name='Сбросить',exact=True).click()
    page.get_by_role('combobox').select_option('low')
    assert '449' in page.locator('.sdx-grid .sdx-price').first.inner_text()
    page.evaluate('window.previewInstance.update({...window.previewProps,products:[{...window.previewProps.products[0],available:false}]})')
    assert page.locator('.sdx-grid .sdx-buy').first.is_disabled()
    page.evaluate('window.previewInstance.update({...window.previewProps,error:true,onRetry:()=>{window.retried=true}})')
    assert page.locator('.sdx-grid article').count()==0
    page.get_by_role('button',name='Повторить',exact=True).click()
    assert page.evaluate('window.retried')
    page.reload()
    page.wait_for_selector('.sdx-grid article')
    for w,h in [(360,800),(390,844),(768,1024),(1024,768),(1920,1080)]:
        page.set_viewport_size(dict(width=w,height=h))
        page.wait_for_timeout(120)
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'),f'overflow {w}'
        if w==390:
            page.screenshot(path=str(root/'mobile.png'),full_page=False)
            page.locator('.sdx-catalog').scroll_into_view_if_needed()
            page.screenshot(path=str(root/'mobile-catalog.png'),full_page=False)
            page.evaluate('scrollTo(0,0)')
    assert not errors,errors
    browser.close()
    print('Browser: 5 viewport widths, region filter, search, reset, price sort, purchase callback, disabled product, load-error retry; no JS errors.')
