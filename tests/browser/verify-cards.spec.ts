import {test,expect} from '@playwright/test';
test('study explanation can be saved, replayed and answered',async({page})=>{
 await page.goto('/spaces'); await page.getByLabel('Your name').fill('Alex'); await page.getByLabel('Room name').fill('Card test');
 await page.getByRole('button',{name:'Create room',exact:true}).click();
 await page.getByRole('combobox',{name:'Room activity'}).selectOption('study');
 await page.locator('.keepsake summary').click();
 await page.getByLabel('Card question').fill('How do we distribute?');
 const box=await page.getByLabel('Handwriting pad').boundingBox(); if(!box)throw Error('Missing pad');
 await page.mouse.move(box.x+12,box.y+18);await page.mouse.down();await page.mouse.move(box.x+82,box.y+46,{steps:4});await page.mouse.up();
 await page.getByRole('button',{name:'Save for the room'}).click();const card=page.locator('.keepsake article');
 await expect(card).toContainText('How do we distribute?');await card.getByText('Unfold card').click();
 await expect(card.locator('[aria-label="Saved handwriting"] polyline')).toHaveCount(1);
 await card.getByLabel('Your reply').fill('Got it');await card.getByText('Reply',{exact:true}).click();await expect(card).toContainText('Got it');
});
