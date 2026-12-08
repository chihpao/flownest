import base64,io,json,os
from PIL import Image
from playwright.sync_api import sync_playwright
assert os.environ.get('GCLOUD_PROJECT')=='demo-flownest' or os.environ.get('GOOGLE_CLOUD_PROJECT')=='demo-flownest'
base='http://localhost:4488'
jpeg=io.BytesIO();Image.new('RGB',(512,512),(70,140,100)).save(jpeg,format='JPEG')
mock_image='data:image/jpeg;base64,'+base64.b64encode(jpeg.getvalue()).decode()
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('FLOWNEST_CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
 contexts=[]
 def tab(width=390):
  c=browser.new_context(viewport={'width':width,'height':900},reduced_motion='reduce',service_workers='block')
  contexts.append(c)
  c.route('**/api/encouragement*',lambda r:r.fulfill(status=503,content_type='application/json',body='{"error":"offline preview"}'))
  page=c.new_page();page.set_default_timeout(15_000)
  return page
 def login(page, name):
  page.goto(base+'/login')
  page.get_by_placeholder('your@email.com').fill(name+'@flownest.invalid')
  page.locator('input[autocomplete="current-password"]').fill('synthetic-test-123')
  with page.expect_response(lambda r:'accounts:signInWithPassword' in r.url) as resp:
   page.locator('form').first.locator('button[type=submit]').click()
  assert resp.value.ok
  page.wait_for_url(lambda u:'/login' not in u)
 def focus(page,title):
  page.goto(base+'/setup');page.locator('#focus-title').fill(title)
  page.get_by_role('button',name='開始專注計時').click()
  page.get_by_role('button',name='提前完成').click()
  page.get_by_text('紀錄已儲存',exact=True).wait_for()
 a=tab();focus(a,'Synthetic guest migration')
 login(a,'PreviewUserA')
 a.goto(base+'/done');a.get_by_role('button',name='條列',exact=True).click();a.get_by_text('Synthetic guest migration',exact=True).first.wait_for()
 assert len(a.evaluate("JSON.parse(localStorage.getItem('flownest_sessions_v1') ?? '[]')"))==0
 focus(a,'Synthetic cloud timer')
 b=tab(1440);login(b,'PreviewUserB')
 a.goto(base+'/chat');a.get_by_text('PreviewUserB',exact=True).first.wait_for()
 a.get_by_placeholder('輸入訊息...').fill('Synthetic first message')
 a.get_by_role('button',name='發送',exact=True).click()
 a.get_by_text('Synthetic first message',exact=True).last.wait_for()
 b.goto(base+'/chat');b.get_by_text('Synthetic first message',exact=True).last.wait_for()
 b.get_by_placeholder('輸入訊息...').fill('Synthetic reply')
 b.get_by_role('button',name='發送',exact=True).click()
 a.get_by_text('Synthetic reply',exact=True).last.wait_for()
 print('Browser: actual Firebase Emulator authenticated chat both directions, first thread and receive live PASS',flush=True)
 more=[]
 def avatar(route):
  more.append(route.request.post_data_json)
  assert route.request.headers.get('authorization','').startswith('Bearer ')
  route.fulfill(status=200,content_type='application/json',body=json.dumps({'imageBase64':mock_image,'model':'@cf/black-forest-labs/flux-1-schnell'}))
 a.route('**/api/avatar',avatar)
 a.goto(base+'/settings/account')
 a.get_by_role('button',name='啟動 AI 頭像工作室').click()
 a.get_by_role('button',name='預覽內建頭像').click()
 a.get_by_text('內建頭像，非 AI 產生',exact=False).wait_for()
 assert not more
 a.get_by_role('combobox',name='角色').select_option('owl')
 a.get_by_role('button',name='產生 AI 頭像').click()
 a.get_by_alt_text('AI 頭像預覽').wait_for()
 assert more==[{'character':'owl','style':'ink','palette':'moss'}]
 a.get_by_role('button',name='設為頭像').click()
 a.get_by_text('帳號頭像已更新。',exact=False).wait_for()
 img=a.get_by_alt_text('目前頭像')
 img.evaluate('(el) => el.decode()')
 assert img.evaluate('(el) => el.naturalWidth')==192
 assert len(img.get_attribute('src'))<=24000
 assert a.evaluate('document.documentElement.scrollWidth === innerWidth')
 a.reload()
 a.get_by_alt_text('目前頭像').wait_for()
 assert a.get_by_alt_text('目前頭像').get_attribute('src').startswith('data:image/jpeg;base64,')
 fresh=tab();login(fresh,'PreviewUserA');fresh.goto(base+'/done');fresh.get_by_role('button',name='條列',exact=True).click()
 fresh.get_by_text('Synthetic cloud timer',exact=True).first.wait_for()
 fresh.get_by_text('Synthetic guest migration',exact=True).first.wait_for()
 print('Browser: two cloud records survive fresh-login context; mock AI avatar + real emulated Firestore persist across reload; fixed settings only; 192px JPEG; no mobile overflow PASS',flush=True)
 for c in contexts:c.close()
