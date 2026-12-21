import type { TestCase, TestStep, TestStepLocator } from '../types/testing';

export interface ReplayStepOutcome {
  testCaseId: string;
  stepIndex: number;
  stepTitle: string;
  action: string;
  status: 'PASSED' | 'FAILED' | 'SKIPPED';
  expectedResult?: string;
  actualResult?: string;
  errorMessage?: string;
  durationMs: number;
}

export interface ReplayProgressEvent {
  testCaseKey: string;
  testCaseTitle: string;
  stepIndex: number;
  totalSteps: number;
  instruction: string;
  status: 'RUNNING' | 'PASSED' | 'FAILED';
}

function interpolateDataset(raw: string | undefined, datasetRow: Record<string, any>): string {
  if (!raw) return '';
  return raw.replace(/\{\{\s*dataset\.([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key) => {
    const val = datasetRow?.[key];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

function isElementVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  const style = window.getComputedStyle(el);
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    style.visibility !== 'hidden' &&
    style.display !== 'none' &&
    style.opacity !== '0'
  );
}

/**
 * Resolves a resilient Aurora locator against the live DOM, ignoring recorder UI elements.
 */
export function findElementByLocator(locator?: TestStepLocator): HTMLElement | null {
  if (!locator) return null;

  const filterOutsideRecorder = (nodes: Iterable<Element>): HTMLElement | null => {
    for (const node of nodes) {
      if (!(node instanceof HTMLElement)) continue;
      if (node.closest('[data-aurora-recorder-ui="true"]')) continue;
      if (isElementVisible(node)) return node;
    }
    return null;
  };

  // 1. data-aurora-field or name
  if (locator.auroraFieldKey) {
    const escaped = CSS.escape(locator.auroraFieldKey);
    const hit = filterOutsideRecorder(
      document.querySelectorAll(`[data-aurora-field="${escaped}"], [name="${escaped}"]`)
    );
    if (hit) return hit;
  }

  // 2. data-testid
  if (locator.dataTestId) {
    const escaped = CSS.escape(locator.dataTestId);
    const hit = filterOutsideRecorder(document.querySelectorAll(`[data-testid="${escaped}"]`));
    if (hit) return hit;
  }

  // 3. aria-label / placeholder / visible label / button text
  const labelTarget = (locator.ariaName || locator.label || '').trim().toLowerCase();
  if (labelTarget) {
    const candidates = document.querySelectorAll(
      'button, a, input, textarea, select, [role="button"], [role="textbox"], [role="combobox"], [aria-label]'
    );
    for (const node of candidates) {
      if (!(node instanceof HTMLElement)) continue;
      if (node.closest('[data-aurora-recorder-ui="true"]')) continue;
      if (!isElementVisible(node)) continue;

      const aria = (node.getAttribute('aria-label') || '').trim().toLowerCase();
      const placeholder = ((node as HTMLInputElement).placeholder || '').trim().toLowerCase();
      const text = (node.innerText || node.textContent || '').trim().replace(/\s+/g, ' ').toLowerCase();

      if (aria === labelTarget || placeholder === labelTarget || text === labelTarget) {
        return node;
      }
    }

    // Partial match fallback
    for (const node of candidates) {
      if (!(node instanceof HTMLElement)) continue;
      if (node.closest('[data-aurora-recorder-ui="true"]')) continue;
      if (!isElementVisible(node)) continue;

      const aria = (node.getAttribute('aria-label') || '').trim().toLowerCase();
      const text = (node.innerText || node.textContent || '').trim().replace(/\s+/g, ' ').toLowerCase();
      if ((aria && aria.includes(labelTarget)) || (text && text.includes(labelTarget))) {
        return node;
      }
    }
  }

  // 4. CSS selector fallback
  if (locator.cssFallback) {
    try {
      const hit = filterOutsideRecorder(document.querySelectorAll(locator.cssFallback));
      if (hit) return hit;
    } catch {
      // ignore invalid CSS selector
    }
  }

  return null;
}

async function waitForElement(
  locator: TestStepLocator | undefined,
  timeoutMs: number,
  signal: AbortSignal
): Promise<HTMLElement | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (signal.aborted) return null;
    const el = findElementByLocator(locator);
    if (el) return el;
    await new Promise((r) => setTimeout(r, 150));
  }
  return findElementByLocator(locator);
}

/**
 * Sets value on a React-controlled <input>, <textarea>, or <select> properly.
 */
function setReactInputValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto =
    el instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
  const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (nativeSetter) {
    nativeSetter.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function highlightElement(el: HTMLElement): () => void {
  const prevOutline = el.style.outline;
  const prevOutlineOffset = el.style.outlineOffset;
  const prevTransition = el.style.transition;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.style.transition = 'outline 150ms ease';
  el.style.outline = '3px solid #7c3aed';
  el.style.outlineOffset = '2px';
  return () => {
    el.style.outline = prevOutline;
    el.style.outlineOffset = prevOutlineOffset;
    el.style.transition = prevTransition;
  };
}

/**
 * Executes an array of Aurora TestCases live inside the current browser tab.
 */
export async function runInAppLiveReplay(options: {
  testCases: TestCase[];
  navigate: (to: string) => void;
  signal: AbortSignal;
  onProgress?: (ev: ReplayProgressEvent) => void;
}): Promise<{ outcomes: ReplayStepOutcome[]; durationMs: number }> {
  const { testCases, navigate, signal, onProgress } = options;
  const startedAt = Date.now();
  const outcomes: ReplayStepOutcome[] = [];

  for (const tc of testCases) {
    if (signal.aborted) break;
    const steps: TestStep[] = Array.isArray(tc.steps) ? tc.steps : [];
    const datasetRows: Record<string, any>[] =
      Array.isArray(tc.dataset) && tc.dataset.length > 0 ? tc.dataset : [{}];
    let globalStepIndex = 0;

    for (let rowIdx = 0; rowIdx < datasetRows.length; rowIdx++) {
      if (signal.aborted) break;
      const datasetRow =
        datasetRows[rowIdx] && typeof datasetRows[rowIdx] === 'object' ? datasetRows[rowIdx] : {};
      const rowPrefix = datasetRows.length > 1 ? `[Row ${rowIdx + 1}] ` : '';

      for (let idx = 0; idx < steps.length; idx++) {
        if (signal.aborted) break;
        const step = steps[idx];
        const stepStart = Date.now();
        const timeoutMs = step.timeoutMs || 5000;

        onProgress?.({
          testCaseKey: tc.key,
          testCaseTitle: tc.title,
          stepIndex: idx,
          totalSteps: steps.length,
          instruction: `${rowPrefix}${step.instruction || step.action}`,
          status: 'RUNNING',
        });

        let status: 'PASSED' | 'FAILED' | 'SKIPPED' = 'PASSED';
        let actualResult = '';
        let errorMessage: string | undefined;

        try {
          if (step.action === 'MANUAL_CHECK') {
            status = 'SKIPPED';
            actualResult = 'Manual UAT step skipped during automated live replay';
          } else if (step.action === 'NAVIGATE') {
            const dest = interpolateDataset(step.url, datasetRow).trim();
            if (!dest) throw new Error('NAVIGATE step is missing a target route/URL.');
            if (/^https?:\/\//i.test(dest)) {
              throw new Error(
                `External URL (${dest}) requires the Playwright runner — In-App Live Replay only drives Aurora routes.`
              );
            }
            navigate(dest);
            await new Promise((r) => setTimeout(r, 600));
            actualResult = `Navigated to ${dest}`;
          } else if (step.action === 'WAIT') {
            const waitMs = Math.min(15000, Math.max(100, Number(step.value) || 1000));
            await new Promise((r) => setTimeout(r, waitMs));
            actualResult = `Waited ${waitMs}ms`;
          } else if (step.action === 'CLICK') {
            const el = await waitForElement(step.target, timeoutMs, signal);
            if (!el) throw new Error(`Could not find element to click (${step.instruction || step.target?.label || step.target?.cssFallback || 'no locator'})`);
            const cleanup = highlightElement(el);
            await new Promise((r) => setTimeout(r, 350));
            el.click();
            await new Promise((r) => setTimeout(r, 250));
            cleanup();
            actualResult = `Clicked "${step.target?.label || el.tagName.toLowerCase()}"`;
          } else if (step.action === 'FILL' || step.action === 'SELECT') {
            const el = await waitForElement(step.target, timeoutMs, signal);
            if (!el) throw new Error(`Could not find input element (${step.instruction || step.target?.label || 'no locator'})`);
            const val = interpolateDataset(step.value, datasetRow);
            const cleanup = highlightElement(el);
            await new Promise((r) => setTimeout(r, 300));
            if (
              el instanceof HTMLInputElement ||
              el instanceof HTMLTextAreaElement ||
              el instanceof HTMLSelectElement
            ) {
              el.focus();
              setReactInputValue(el, val);
            } else {
              throw new Error(`Matched element <${el.tagName.toLowerCase()}> is not an input/select.`);
            }
            await new Promise((r) => setTimeout(r, 200));
            cleanup();
            actualResult = `Entered value into "${step.target?.label || el.tagName.toLowerCase()}"`;
          } else if (step.action === 'ASSERT_VISIBLE') {
            const el = await waitForElement(step.target, timeoutMs, signal);
            if (!el) throw new Error(`Expected element to be visible, but it was not found.`);
            const cleanup = highlightElement(el);
            await new Promise((r) => setTimeout(r, 300));
            cleanup();
            actualResult = 'Element is visible';
          } else if (step.action === 'ASSERT_TEXT') {
            const expected = interpolateDataset(step.expected || step.value, datasetRow).trim();
            if (!expected) throw new Error('ASSERT_TEXT step is missing expected text.');
            const el = step.target ? await waitForElement(step.target, timeoutMs, signal) : document.body;
            const haystack = (el?.innerText || el?.textContent || '').toLowerCase();
            if (!haystack.includes(expected.toLowerCase())) {
              throw new Error(`Expected text "${expected}" was not found on screen.`);
            }
            actualResult = `Verified text "${expected}" is present`;
          } else {
            status = 'SKIPPED';
            actualResult = `${step.action} runs on the server runner — skipped in browser replay`;
          }
        } catch (err: any) {
          status = 'FAILED';
          errorMessage = err?.message || 'Step failed during live replay';
        }

        outcomes.push({
          testCaseId: tc.id,
          stepIndex: globalStepIndex++,
          stepTitle: `${rowPrefix}${step.instruction || `Step ${idx + 1}`}`,
          action: step.action,
          status,
          expectedResult: step.expected,
          actualResult: actualResult || undefined,
          errorMessage,
          durationMs: Math.max(10, Date.now() - stepStart),
        });

        onProgress?.({
          testCaseKey: tc.key,
          testCaseTitle: tc.title,
          stepIndex: idx,
          totalSteps: steps.length,
          instruction: `${rowPrefix}${step.instruction || step.action}`,
          status: status === 'FAILED' ? 'FAILED' : 'PASSED',
        });

        if (status === 'FAILED' && !step.optional) {
          break;
        }
      }
    }
  }

  return { outcomes, durationMs: Date.now() - startedAt };
}
