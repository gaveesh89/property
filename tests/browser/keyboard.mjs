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
  const label = await control.evaluate((element, target) =>
    Array.from(element.options).find(option => option.value === target)?.label, value);
  if (!label) throw new Error('Expected choice is missing');
  // Type-ahead selects the option on both macOS and Linux native selects.
  await page.keyboard.type(label);
  if (await control.inputValue() !== value) throw new Error('Keyboard selection failed: ' + label);
}
