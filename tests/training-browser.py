"""Exercise Scratch training in Edge with outside network blocked. Use a fresh test server."""
import os
import re
import sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:43161"
assert urlparse(base).hostname == "127.0.0.1"
out = os.environ.get("XIWO_TRAINING_QA_DIR")

with sync_playwright() as p:
    edge = p.chromium.launch(channel="msedge", headless=True)
    sa = edge.new_context(viewport={"width":1366,"height":768}, reduced_motion="reduce")
    ta = edge.new_context(viewport={"width":1024,"height":768}, reduced_motion="reduce")
    errs, external, missing = [], [], []
    def route(r):
        if r.request.url.startswith(base+"/"): r.continue_()
        else: external.append(r.request.url); r.abort()
    for ctx in (sa,ta):
        ctx.route("**/*",route)
    s,t = sa.new_page(),ta.new_page()
    s.set_default_timeout(7000);t.set_default_timeout(7000)
    for page in (s,t):
        page.on("pageerror",lambda e: errs.append(str(e)))
        page.on("console",lambda m: print("Console", m.text) if m.type=="error" else None)
        page.on("response",lambda res: missing.append(res.url) if "/vendor/" in res.url and res.status>=400 else None)

    def enter(page,name):
        page.get_by_role("button",name=re.compile(name)).click()
        expect(page.locator(".scratch-space .blocklySvg").first).to_be_visible(timeout=5000)

    def number(page,old,new):
        print('Editing repeat from',old,'to',new,flush=True)
        field=page.locator(".blocklyBlockCanvas").first.get_by_text(str(old),exact=True).first
        field.click()
        editor=page.locator(".blocklyHtmlInput")
        expect(editor).to_be_visible()
        editor.fill(str(new))
        editor.press("Enter")

    def run(page):
        page.get_by_role("button",name="运行作品").click()
        expect(page.locator(".feedback").first).to_be_visible()

    s.goto(base+"/student/login.html")
    s.locator("#username").select_option("s01")
    s.locator("#password").fill("Training-Test-716")
    s.locator("#btn-submit").click()
    expect(s.locator(".student-nav")).to_be_visible()
    shell=lambda page:page.evaluate("""() => {
        const b=getComputedStyle(document.body),n=getComputedStyle(document.querySelector('header'));
        return [b.backgroundColor,b.backgroundImage,n.backgroundColor,n.borderBottomWidth,n.borderBottomColor];
    }""")
    home_shell=shell(s)
    if out:s.screenshot(path=os.path.join(out,"pet-home-reference.png"),full_page=False)
    s.get_by_role("button",name="🧩 编程挑战").click()
    expect(s.get_by_role("heading",name="宠物编程训练营")).to_be_visible()
    assert shell(s)==home_shell,"Training and pet home need the same shell"
    expect(s.locator(".training-nav .stat-coin-pill")).to_be_visible()
    if out:s.screenshot(path=os.path.join(out,"training-series.png"),full_page=True)
    assert s.locator(".quest").count()==50
    s.get_by_role('button',name='挑战',exact=True).click()
    assert 0<s.locator('.quest').count()<50
    s.get_by_role('button',name='全部难度',exact=True).click()
    assert s.locator('.quest').count()==50
    expect(s.get_by_text(re.compile(r'通关奖励共 \d+ 课堂币'))).to_be_visible()
    assert "积分" not in s.locator("#studio").inner_text()
    expect(s.get_by_role("button",name=re.compile("双拐角巡逻"))).to_contain_text("+25 课堂币")
    if out:s.screenshot(path=os.path.join(out,"training-twelve.png"),full_page=True)
    enter(s,"多拿了两块")
    assert not s.locator("input[type=radio]").count()
    print("STAGE Scratch SVG present")
    if out: s.screenshot(path=os.path.join(out,"scratch-initial.png"),full_page=True)
    assert s.locator(".studio-editor").bounding_box()["x"] < s.locator(".studio-stage").bounding_box()["x"]
    expect(s.locator(".pet-stage image[href*='cloud_bakery']")).to_be_visible()
    s.emulate_media(reduced_motion="no-preference")
    s.get_by_role("button",name="运行作品").click()
    expect(s.locator(".pet-stage")).to_have_attribute("data-col","1")
    s.get_by_role("button",name="暂停播放").click()
    paused=s.locator(".pet-stage").get_attribute("data-col")
    s.wait_for_timeout(680)
    expect(s.locator(".pet-stage")).to_have_attribute("data-col",paused)
    s.get_by_role("button",name="继续播放").click()
    expect(s.locator(".feedback").first).to_contain_text("再试试",timeout=5500)
    expect(s.locator(".pet-stage")).to_have_attribute("data-col","5")
    s.get_by_label("查看运行步骤").press("Home")
    expect(s.locator(".pet-stage")).to_have_attribute("data-col","0")
    s.get_by_label("查看运行步骤").press("End")
    expect(s.locator(".pet-stage")).to_have_attribute("data-col","5")
    s.emulate_media(reduced_motion="reduce")
    number(s,5,3)
    run(s)
    expect(s.locator(".feedback").first).to_contain_text("+10 课堂币")
    expect(s.locator(".evidence")).to_contain_text("用循环完成收集")
    if out: s.screenshot(path=os.path.join(out,"scratch-student.png"),full_page=True)
    s.reload()
    expect(s.get_by_role("button",name=re.compile("多拿了两块"))).to_contain_text("已通关")
    enter(s,"多拿了两块")
    expect(s.locator(".blocklyBlockCanvas").first.get_by_text("3",exact=True).first).to_be_visible()
    s.wait_for_timeout(480)
    run(s)
    expect(s.locator(".feedback").first).to_contain_text("通关")
    assert "+10 课堂币" not in s.locator(".feedback").first.inner_text()
    s.get_by_role("button",name=re.compile("返回选题")).click()
    enter(s,"沿路收饼干")
    # Drag an actual flyout block into the work area. A disconnected block is not a program.
    src=s.locator(".blocklyFlyout .blocklyText").filter(has_text="前进 1 格").first
    expect(src).to_be_visible()
    sp=src.bounding_box()
    src_block=src.locator("xpath=ancestor::*[@data-id][1]").bounding_box()
    hat=s.locator(".blocklyBlockCanvas").first.locator("g[data-id]").first.bounding_box()
    tx=hat["x"]+(sp["x"]+sp["width"]/2-src_block["x"])
    ty=hat["y"]+hat["height"]-4+(sp["y"]+sp["height"]/2-src_block["y"])
    s.mouse.move(sp["x"]+sp["width"]/2,sp["y"]+sp["height"]/2)
    s.mouse.down();s.mouse.move(tx,ty,steps=22);s.mouse.up()
    expect(s.locator(".blocklyBlockCanvas:not(.blocklyFlyout .blocklyBlockCanvas) .blocklyText").filter(has_text="前进 1 格").first).to_be_visible()
    attached=s.evaluate("""async () => {
        const B=await import('/shared/vendor/scratch-blocks-2.2.21/main.mjs');
        return B.getMainWorkspace().getTopBlocks(false).find(b=>b.type==='event_whenflagclicked').getNextBlock()?.type;
    }""")
    if out:s.screenshot(path=os.path.join(out,"scratch-drag.png"),full_page=True)
    assert attached=="pet_move",attached
    s.get_by_role("button",name=re.compile("返回选题")).click()
    enter(s,"别撞墙")
    expect(s.locator(".blocklyBlockCanvas").first.get_by_text("前面有墙？",exact=True)).to_be_visible()
    expect(s.locator(".pet-stage image[href*='bamboo_hotspring']")).to_be_visible()
    if out: s.screenshot(path=os.path.join(out,"stage-maze.png"),full_page=True)

    s.get_by_role('button',name=re.compile('返回选题')).click()
    enter(s,'看到才拿')
    assert not s.locator('input[type=radio]').count()
    expect(s.locator('.blocklyFlyout').get_by_text('脚下有饼干？',exact=True)).to_be_visible()
    s.evaluate("""async () => {
        const B=await import('/shared/vendor/scratch-blocks-2.2.21/main.mjs');
        const w=B.getMainWorkspace(),root=w.getTopBlocks(false).find(b=>b.type==='event_whenflagclicked');
        const r=w.newBlock('control_repeat'), nb=w.newBlock('math_whole_number'), m=w.newBlock('pet_move'), cond=w.newBlock('control_if_else'), sensor=w.newBlock('pet_item'), take=w.newBlock('pet_take');
        for(const b of [r,nb,m,cond,sensor,take]){b.initSvg();b.render();}
        nb.setFieldValue('3','NUM');
        r.getInput('TIMES').connection.connect(nb.outputConnection);
        r.getInput('SUBSTACK').connection.connect(m.previousConnection);
        m.nextConnection.connect(cond.previousConnection);
        cond.getInput('CONDITION').connection.connect(sensor.outputConnection);
        cond.getInput('SUBSTACK').connection.connect(take.previousConnection);
        root.nextConnection.connect(r.previousConnection);
    }""")
    run(s)
    expect(s.locator('.feedback').first).to_contain_text('通关')
    expect(s.locator('.evidence')).to_contain_text('换地图仍能完成任务')
    if out:s.screenshot(path=os.path.join(out,'training-collect.png'),full_page=True)

    t.goto(base+"/teacher/")
    teacher_shell=shell(t)
    t.get_by_role("button",name="🧩 编程题库").click()
    expect(t.locator(".teacher-header")).to_be_visible()
    assert shell(t)==teacher_shell,"The question bank must use the teacher shell"
    if out:t.screenshot(path=os.path.join(out,"training-teacher.png"),full_page=True)
    t.get_by_role("button",name="本班已通关作品").click()
    t.locator("summary").filter(has_text="多拿了两块").click()
    expect(t.get_by_text("用循环完成收集",exact=False).first).to_be_visible()
    t.get_by_role("button",name=re.compile("回题库")).click()
    t.get_by_role("button",name=re.compile("多拿了两块")).click()
    t.get_by_role("button",name="复制这道题").click()
    t.get_by_label("题目名称").fill("调试作品预览")
    reward=t.get_by_label("首次通关奖励（课堂币）")
    expect(reward).to_have_value("2")
    reward.select_option(label="25 课堂币")
    t.get_by_role("button",name="预览",exact=True).click()
    expect(t.get_by_text("教师预览 · 不发课堂币")).to_be_visible()
    expect(t.locator(".scratch-space .blocklySvg").first).to_be_visible()
    number(t,5,3)
    run(t)
    expect(t.locator(".feedback").first).to_contain_text("预览通过")
    t.get_by_role("button",name=re.compile("返回编辑")).click()
    t.get_by_role("button",name="发布",exact=True).click()
    expect(t.get_by_text("✓ 已发布，学生刷新就能看到。")).to_be_visible()
    s.reload()
    expect(s.get_by_role("button",name=re.compile("调试作品预览"))).to_contain_text("+25 课堂币")
    for page in (s,t):assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    s.set_viewport_size({"width":1024,"height":768})
    enter(s,"调试作品预览")
    assert s.locator(".studio-editor").bounding_box()["x"] < s.locator(".studio-stage").bounding_box()["x"]
    assert s.evaluate("document.documentElement.scrollWidth <= innerWidth")
    if out:s.screenshot(path=os.path.join(out,"training-1024.png"),full_page=True)
    s.set_viewport_size({"width":390,"height":844})
    assert s.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert s.locator(".studio-stage").bounding_box()["y"] > s.locator(".studio-editor").bounding_box()["y"]
    assert not errs,errs
    assert not external,external
    assert not missing,missing
    print("EDGE PASS: Scratch drag, debug & run, evidence, student draft, teacher work, preview & publishing; outside network blocked")
    edge.close()
