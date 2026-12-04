import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SearchInput } from './search-input';

describe('SearchInput', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces onSearch by 500ms and clears immediately when clear button is clicked', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();

    render(<SearchInput placeholder="Qidirish" clearLabel="Tozalash" onSearch={onSearch} />);

    const input = screen.getByRole('searchbox');
    fireEvent.change(input, { target: { value: 'konst' } });

    act(() => {
      vi.advanceTimersByTime(499);
    });
    expect(onSearch).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'konstitutsiya' } });
    act(() => {
      vi.advanceTimersByTime(499);
    });
    expect(onSearch).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenLastCalledWith('konstitutsiya');

    const clearButton = screen.getByRole('button', { name: 'Tozalash' });
    fireEvent.click(clearButton);

    expect(input).toHaveValue('');
    expect(onSearch).toHaveBeenCalledTimes(2);
    expect(onSearch).toHaveBeenLastCalledWith('');
  });
});
