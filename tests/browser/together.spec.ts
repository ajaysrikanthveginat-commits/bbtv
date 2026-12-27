import {expect,test,type Page} from "@playwright/test";

async function create(page:Page,mode:string){
  await page.goto("/spaces?mode="+mode);
  await page.getByLabel("Your name").fill("Alex");
  await page.getByLabel("Room name").fill("Together room");
  await page.getByRole("button",{name:"Create room",exact:true}).click();
  await expect(page.getByRole("navigation",{name:"Call controls"})).toBeVisible();
  await page.getByRole("button",{name:"Invite",exact:true}).click();
  const link=await page.getByRole("textbox",{name:"Room invite link"}).inputValue();
  await page.getByRole("button",{name:"Close invite"}).click();return link;
}
async function join(page:Page,link:string){
  await page.goto(link);await page.getByLabel("Your name").fill("Sam");await page.getByRole("button",{name:"Join room",exact:true}).click();await expect(page.getByRole("navigation",{name:"Call controls"})).toBeVisible();
}
test("Family Circle creates a reusable link, hides scheduled video and supports synchronized play",async({page,browser})=>{
  const link=await create(page,"family"),context=await browser.newContext();
  try{
    const guest=await context.newPage();await join(guest,link);
    await page.locator(".together-panel").filter({hasText:"Family Circle"}).locator("summary").first().click();
    await page.getByRole("button",{name:"Create family circle"}).click();
    const pass=await page.getByLabel("Reusable family invitation").inputValue();expect(pass).toMatch(/#circle=[a-f0-9]{48}$/);
    await page.getByRole("button",{name:"Plan event"}).click();await page.getByLabel("Celebration name").fill("Birthday surprise");
    const date=new Date(Date.now()+3600_000);const local=new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
    await page.getByLabel("Reveal date and time").fill(local);await page.getByLabel("Surprise AV video").fill("https://example.test/private-surprise.mp4");
    await page.getByRole("button",{name:"Schedule celebration"}).click();
    await expect(guest.getByText("Birthday surprise",{exact:true})).toBeVisible();
    await expect(guest.getByText(/Surprise unlocks in/)).toBeVisible();
    expect(await guest.locator("body").innerHTML()).not.toContain("private-surprise.mp4");
    const pending=guest.waitForEvent("download");await guest.getByRole("button",{name:"Calendar reminder"}).click();expect((await pending).suggestedFilename()).toBe("BBTV-celebration.ics");
    await page.locator(".game-night summary").click();await page.getByRole("button",{name:/Three in a row/}).click();
    const first=page.getByRole("button",{name:"Row 1, column 1: empty"});await first.click();
    await expect(guest.getByRole("button",{name:"Row 1, column 1: X"})).toBeVisible();
    await guest.getByRole("button",{name:"Row 2, column 2: empty"}).click();
    await expect(page.getByRole("button",{name:"Row 2, column 2: O"})).toBeVisible();
    await guest.getByRole("button",{name:"Leave",exact:true}).click();await page.getByRole("button",{name:"Leave",exact:true}).click();
    await join(guest,pass);await expect(guest.getByText("Birthday surprise",{exact:true})).toBeVisible();
  }finally{await context.close();}
});
test("Meet exposes the shared transcript and requires every participant's consent before recording",async({page,browser})=>{
  const link=await create(page,"meet"),context=await browser.newContext();
  try{
    const guest=await context.newPage();await join(guest,link);
    await page.locator(".meeting-capture summary").click();await page.getByRole("button",{name:"Request recording"}).click();
    await expect(guest.getByText(/Recording requested/)).toBeVisible();
    await expect(page.getByRole("button",{name:"Start recording",exact:true})).toBeDisabled();
    await page.getByRole("button",{name:"I agree to recording"}).click();await expect(page.getByRole("button",{name:"Start recording",exact:true})).toBeDisabled();
    await guest.getByRole("button",{name:"I agree to recording"}).click();await expect(page.getByRole("button",{name:"Start recording",exact:true})).toBeEnabled();
    await guest.getByRole("button",{name:"Decline / cancel"}).click();await expect(page.getByRole("button",{name:"Request recording",includeHidden:true})).toHaveCount(1);
    // A cancelled request closes the panel; explicitly reopen it to use captions.
    if(!(await page.getByLabel("Caption or spoken line").isVisible()))await page.locator(".meeting-capture summary").click();
    if(!(await guest.getByLabel("Caption or spoken line").isVisible()))await guest.locator(".meeting-capture summary").click();
    await guest.getByLabel("Caption or spoken line").fill("Decide the next meeting date.");await guest.getByRole("button",{name:"Share caption"}).click();
    await expect(page.getByRole("log").getByText("Decide the next meeting date.")).toBeVisible();
    const pending=page.waitForEvent("download");await page.getByRole("button",{name:"Export transcript"}).click();expect((await pending).suggestedFilename()).toBe("BBTV-meeting-transcript.txt");
  }finally{await context.close();}
});
