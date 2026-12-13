// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

beforeEach(() => {
  const fake = async (url: string) => new Response(JSON.stringify(url.includes('osv.dev') ? { results: [] } : {}), { status: 200 });
  vi.stubGlobal('fetch', vi.fn(fake));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('inspects the example on load', async () => {
    render(<App />);
    expect(await screen.findByRole('region', { name: 'Inspection result' })).toBeTruthy();
    expect(screen.getByText('flatmap-stream')).toBeTruthy();
  });

  it('explains a bad lockfile', async () => {
    render(<App />);
    await screen.findByRole('region', { name: 'Inspection result' });
    fireEvent.change(screen.getByLabelText('After'), { target: { value: 'oops' } });
    fireEvent.click(screen.getByRole('button', { name: 'Inspect the change' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/not valid JSON/);
  });
});
