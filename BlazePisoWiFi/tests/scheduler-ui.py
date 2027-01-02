from pathlib import Path
from playwright.sync_api import sync_playwright
import sys

out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
 p=b.new_page(viewport={'width':1440,'height':1000});errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#scheduler')
 p.locator('#schedule-demo-clock').fill('2027-01-04T07:00');p.locator('#schedule-demo-clock').dispatch_event('change')
 p.locator('#schedule-clock').filter(has_text='2027-01-04 07:00').wait_for()
 sales=p.evaluate('station.sales.length');money=p.evaluate('station.sales.reduce((n,r)=>n+r.cents,0)')
 def save(name,kind,argtime='07:00'):
  p.locator('#schedule-id').fill(name);p.locator('#schedule-kind').select_option(kind);p.locator('#schedule-time').fill(argtime)
 def submit():
  p.locator('#schedule-form button').click();p.locator('#schedule-status').filter(has_text='saved').wait_for()
 def run(name):
  p.locator('#schedule-rows tr').filter(has_text=name).get_by_role('button',name='Run if due',exact=True).click()
 save('morning-free','free_time');p.locator('#schedule-free-seconds').fill('5');submit();run('morning-free')
 p.wait_for_function("station.scheduleRuns?.some(r=>r.id==='morning-free'&&r.affected===3)")
 assert p.evaluate('station.sessions[2].held')==1020
 run('morning-free');p.locator('#schedule-status').filter(has_text='already recorded').wait_for();assert p.evaluate('station.sessions[2].held')==1020
 assert p.evaluate('station.sales.length')==sales and p.evaluate('station.sales.reduce((n,r)=>n+r.cents,0)')==money
 save('morning-free','free_time');p.locator('#schedule-free-seconds').fill('10');submit();run('morning-free');p.locator('#schedule-status').filter(has_text='already recorded').wait_for();assert p.evaluate('station.sessions[2].held')==1020
 # Scheduled prices must not change an open purchase's snapshot.
 p.evaluate("guestCommand('collect slot1')")
 save('morning-price','set_rate');p.locator('#schedule-rate-seconds').fill('2');p.locator('#schedule-rate-cents').fill('0.50');submit();run('morning-price')
 p.wait_for_function('station.seconds===120&&station.cents===50');assert p.evaluate('coinWindow.seconds')==600
 p.evaluate("guestCommand('pulse 1')");assert p.evaluate('station.sales.at(-1).seconds')==600 and p.evaluate('station.sales.at(-1).cents')==100
 p.evaluate("guestCommand('finish '+coinWindow.id)")
 save('slot-price','set_rate');p.locator('#schedule-scope').select_option('slot1');p.locator('#schedule-rate-seconds').fill('5');p.locator('#schedule-rate-cents').fill('1');submit();run('slot-price');p.wait_for_function('station.slotRates?.slot1?.[0]===300')
 save('slot-reset','reset_rate');p.locator('#schedule-scope').select_option('slot1');p.locator('#schedule-form button').click();p.locator('#schedule-status').filter(has_text='same minute').wait_for()
 p.locator('#schedule-rows tr').filter(has_text='slot-price').get_by_role('button',name='Disable',exact=True).click();p.wait_for_function("station.schedules['slot-price'][3]===0")
 save('slot-reset','reset_rate');p.locator('#schedule-scope').select_option('slot1');submit();run('slot-reset');p.wait_for_function('!station.slotRates.slot1')
 save('not-due','free_time','08:00');submit();run('not-due');p.locator('#schedule-status').filter(has_text='not due').wait_for()
 p.locator('#schedule-rows tr').filter(has_text='not-due').get_by_role('button',name='Disable',exact=True).click();p.wait_for_function("station.schedules['not-due'][3]===0")
 p.reload();p.locator('#schedule-runs').filter(has_text='morning-free').wait_for();assert p.evaluate('station.sessions[2].held')==1020
 p.locator('#schedule-demo-clock').fill('2027-01-05T07:00');p.locator('#schedule-demo-clock').dispatch_event('change');run('morning-free');p.wait_for_function("station.scheduleRuns.filter(r=>r.id==='morning-free').length===2");assert p.evaluate('station.sessions[2].held')==1620
 p.set_viewport_size({'width':390,'height':844});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 assert not errors,errors
 b.close();print('PASS scheduled free credit, no sales inflation, same-day dedupe/resave/reload, next day, price snapshots, controller overrides/reset, due checks and disable')
