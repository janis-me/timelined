import { describe, expect, it } from 'vitest';
import { mountRegistered } from './fixtures/mount';

function wait(ms: number): Promise<void> {
  return new Promise(resolve => {
    setTimeout(resolve, ms);
  });
}

/** `a` has the Focus and the browser's focus, and an announcer element is registered. */
function mountAnnouncer() {
  const fixture = mountRegistered();
  const announcer = document.createElement('div');
  fixture.root.after(announcer);
  const unregister = fixture.dom.announcer(announcer);
  fixture.timeline.commands.focus({ id: 'a' });
  return { ...fixture, announcer, unregister };
}

describe('the announcer element', () => {
  it('gets the text of an announcement after a moment, so screen readers notice the change', async () => {
    const { timeline, announcer } = mountAnnouncer();

    timeline.commands.grab({});
    const right = announcer.textContent;
    await wait(300);

    expect([right, announcer.textContent]).toEqual(['', expect.stringMatching(/^Grabbed a\./)]);
  });

  it('gets only the last of announcements that follow each other quickly', async () => {
    const { timeline, announcer } = mountAnnouncer();
    timeline.commands.grab({});

    timeline.commands.grabStep({ direction: 'later' });
    timeline.commands.grabStep({ direction: 'later' });
    await wait(300);

    expect(announcer.textContent).toBe('Start 0:00.002.');
  });

  it('is emptied right away for the next announcement, so the same text is announced again', async () => {
    const { timeline, announcer } = mountAnnouncer();
    timeline.commands.grab({});
    await wait(300);

    timeline.commands.grabStep({ direction: 'later' });

    expect(announcer.textContent).toBe('');
  });

  it('gets nothing after its cleanup ran', async () => {
    const { timeline, announcer, unregister } = mountAnnouncer();
    unregister();

    timeline.commands.grab({});
    await wait(300);

    expect(announcer.textContent).toBe('');
  });
});
