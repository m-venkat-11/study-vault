import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../../App';
import { LOCAL_WORKSPACE_UID } from '../../contexts/AuthContext';
import { localDb } from '../../db/indexedDb';

describe('StudyVault End-to-End Workspace Flows', () => {
  beforeEach(async () => {
    localStorage.clear();
    window.history.pushState({}, '', '/');
    await localDb.clearAllUserData(LOCAL_WORKSPACE_UID);
    document.documentElement.setAttribute('data-theme', 'starlight-minimal');
  });

  it('supports local workspace entry, academic setup, Quick Save, Inbox triage, Search, and 6-theme switching', async () => {
    render(<App />);

    // 1. Auth screen in unconfigured mode
    expect(await screen.findByText(/Your Academic Universe/i)).toBeInTheDocument();
    const nameInput = screen.getByLabelText(/Display Name/i);
    fireEvent.change(nameInput, { target: { value: 'Parker V' } });
    fireEvent.click(screen.getByRole('button', { name: /Open Local Workspace/i }));

    // 2. Onboarding state on Dashboard (zero fake data)
    expect(await screen.findByText(/Welcome back, Parker!/i)).toBeInTheDocument();
    expect(screen.getByText(/Create your first academic year and semester/i)).toBeInTheDocument();

    // 3. Create Academic Year, Semester, and Subjects
    fireEvent.click(screen.getByRole('button', { name: /Set Up Academic Structure/i }));
    fireEvent.change(screen.getByPlaceholderText(/Java, DBMS/i), {
      target: { value: 'Java, DBMS' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

    expect(await screen.findByRole('heading', { name: 'Java' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'DBMS' })).toBeInTheDocument();
    expect(screen.getAllByText('0 resources').length).toBeGreaterThanOrEqual(2);

    // 4. Quick Save a text note directly to Java
    fireEvent.click(screen.getAllByRole('button', { name: /Quick Save/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Text Note/i }));
    fireEvent.change(screen.getByPlaceholderText(/Java Inheritance Key Points/i), {
      target: { value: 'Java Inheritance Summary' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Write or paste formulas/i), {
      target: { value: 'extends keyword and method overriding' },
    });
    const destSelect = screen.getByDisplayValue(/Universal Inbox/i);
    const javaOption = Array.from(destSelect.querySelectorAll('option')).find((o) =>
      o.textContent?.includes('Java'),
    );
    expect(javaOption).toBeTruthy();
    fireEvent.change(destSelect, { target: { value: javaOption!.value } });
    fireEvent.click(screen.getByRole('button', { name: /Save Resource/i }));

    await waitFor(() => {
      expect(screen.getByText('1 resource')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /^Quick Save$/i })).not.toBeInTheDocument();
    });

    // 5. Quick Save a YouTube link into Universal Inbox
    fireEvent.click(screen.getAllByRole('button', { name: /Quick Save/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Link \/ AI Chat/i }));
    fireEvent.change(screen.getByPlaceholderText(/https:\/\/youtube\.com/i), {
      target: { value: 'https://youtu.be/testVideo123' },
    });
    const destSelect2 = screen.getByLabelText(/Save Destination/i);
    fireEvent.change(destSelect2, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Resource/i }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /^Quick Save$/i })).not.toBeInTheDocument();
    });

    // 6. Navigate to Universal Inbox and assign to DBMS
    fireEvent.click(screen.getAllByRole('link', { name: /Inbox/i })[0]);
    expect(await screen.findByText(/YouTube Video \(testVideo123\)/i)).toBeInTheDocument();

    const rowAssign = screen.getByLabelText(/Assign subject for YouTube Video/i);
    const dbmsOption = Array.from(rowAssign.querySelectorAll('option')).find((o) =>
      o.textContent?.includes('DBMS'),
    );
    fireEvent.change(rowAssign, { target: { value: dbmsOption!.value } });

    expect(await screen.findByText(/Inbox Zero/i)).toBeInTheDocument();

    // 7. Search globally for "method overriding"
    fireEvent.click(screen.getAllByRole('link', { name: /^Search$/i })[0]);
    const globalSearchBox = await screen.findByPlaceholderText(/Try searching "Java inheritance"/i);
    fireEvent.change(globalSearchBox, { target: { value: 'method overriding' } });
    expect(await screen.findByText('Java Inheritance Summary')).toBeInTheDocument();

    // 8. Switch Cosmic Glass Theme in Settings (default Starlight Minimal -> Nebula Pro)
    fireEvent.click(screen.getAllByRole('link', { name: /Settings/i })[0]);
    expect(await screen.findByText(/Default: Starlight Minimal/i)).toBeInTheDocument();
    expect(document.documentElement.getAttribute('data-theme')).toBe('starlight-minimal');

    fireEvent.click(screen.getByRole('button', { name: /Nebula Pro/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('nebula-pro');
  });

  it('supports sorting Subject resources by First Added, Last Added, Date Wise, and pinning items to top', async () => {
    render(<App />);

    expect(await screen.findByText(/Your Academic Universe/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Open Local Workspace/i }));
    expect(await screen.findByRole('button', { name: /Set Up Academic Structure/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Set Up Academic Structure/i }));
    fireEvent.change(screen.getByPlaceholderText(/Java, DBMS/i), {
      target: { value: 'OS' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

    const osHeading = await screen.findByRole('heading', { name: 'OS' });
    fireEvent.click(osHeading);

    expect(await screen.findByRole('button', { name: /Add Resource/i })).toBeInTheDocument();

    // Add 2 notes sequentially inside OS so createdAt differs cleanly
    const addNote = async (title: string, body: string) => {
      fireEvent.click(screen.getByRole('button', { name: /Add Resource/i }));
      fireEvent.click(screen.getByRole('button', { name: /^Text Note$/i }));
      fireEvent.change(screen.getByPlaceholderText(/Java Inheritance Key Points/i), {
        target: { value: title },
      });
      fireEvent.change(screen.getByPlaceholderText(/Write or paste formulas/i), {
        target: { value: body },
      });
      fireEvent.click(screen.getByRole('button', { name: /Save Resource/i }));
      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: /^Quick Save$/i })).not.toBeInTheDocument();
      });
    };

    await addNote('Lecture 1 Processes', 'PCB and process states');
    await new Promise((r) => setTimeout(r, 15));
    await addNote('Lecture 2 Threads', 'User vs kernel threads');

    expect(await screen.findByText('Lecture 1 Processes')).toBeInTheDocument();
    expect(screen.getByText('Lecture 2 Threads')).toBeInTheDocument();

    // Default: Last added -> Lecture 2 before Lecture 1
    const orderBefore = screen
      .getAllByText(/Lecture \d/)
      .map((el) => el.textContent);
    expect(orderBefore).toEqual(['Lecture 2 Threads', 'Lecture 1 Processes']);

    // Switch to First added -> Lecture 1 before Lecture 2
    fireEvent.click(screen.getByRole('button', { name: /First added/i }));
    const orderFirst = screen
      .getAllByText(/Lecture \d/)
      .map((el) => el.textContent);
    expect(orderFirst).toEqual(['Lecture 1 Processes', 'Lecture 2 Threads']);

    // Pin Lecture 2 Threads -> moves into Pinned section at top even in First added mode!
    fireEvent.click(screen.getByLabelText('Pin Lecture 2 Threads'));
    expect(await screen.findByText(/Pinned \(1\)/i)).toBeInTheDocument();
    const orderAfterPin = screen
      .getAllByText(/Lecture \d/)
      .map((el) => el.textContent);
    expect(orderAfterPin).toEqual(['Lecture 2 Threads', 'Lecture 1 Processes']);

    // Switch to Date wise -> Today group appears cleanly
    fireEvent.click(screen.getByRole('button', { name: /Date wise/i }));
    expect(screen.getByText(/Today •/i)).toBeInTheDocument();
  });
});
