// Reach the control from the current focus exactly as a keyboard user would.
export async function tabTo(page, control) {
  for (let tab = 0; tab < 80; tab++) {
    if (await control.evaluate(element => element === document.activeElement)) return;
    const inGroup = await control.evaluate(el =>
      el.type === 'radio' && document.activeElement?.type === 'radio' &&
      document.activeElement.name === el.name);
    await page.keyboard.press(inGroup ? 'ArrowRight' : 'Tab');
  }
  throw new Error('Control is unreachable in the tab order');
}

export async function typeInto(page, control, value) {
  await tabTo(page, control);
  await page.keyboard.type(value);
}

export async function selectWithKeys(page, control, value) {
  await tabTo(page, control);
  const index = await control.evaluate((element, target) =>
    Array.from(element.options).findIndex(option => option.value === target), value);
  if (index < 0) throw new Error('Expected choice is missing');
  await page.keyboard.press('Home');
  for (let i = 0; i < index; i++) await page.keyboard.press('ArrowDown');
}
