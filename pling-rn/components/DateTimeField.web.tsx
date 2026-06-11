import { colors } from '@/theme/tokens';

/* Web build: a real HTML <input type="date|time"> (native browser picker).
   Metro resolves this over DateTimeField.tsx on web. */
export function DateTimeField({ mode, value, onChange, minimumDate, maximumDate }: {
  mode: 'date' | 'time';
  value: Date;
  onChange: (d: Date) => void;
  minimumDate?: Date;
  maximumDate?: Date;
}) {
  const pad = (n: number) => String(n).padStart(2, '0');
  const dateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const timeStr = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

  const onInput = (e: { target: { value: string } }) => {
    const v = e.target.value;
    if (!v) return;
    const next = new Date(value);
    if (mode === 'date') {
      const [y, m, d] = v.split('-').map(Number);
      next.setFullYear(y, m - 1, d);
    } else {
      const [h, min] = v.split(':').map(Number);
      next.setHours(h, min, 0, 0);
    }
    onChange(next);
  };

  return (
    <input
      type={mode}
      value={mode === 'date' ? dateStr(value) : timeStr(value)}
      min={mode === 'date' && minimumDate ? dateStr(minimumDate) : undefined}
      max={mode === 'date' && maximumDate ? dateStr(maximumDate) : undefined}
      onChange={onInput}
      style={{
        flex: 1,
        backgroundColor: '#faf5f8',
        border: 'none',
        outline: 'none',
        borderRadius: 14,
        padding: '13px 15px',
        fontSize: 15,
        fontFamily: 'inherit',
        fontWeight: 600,
        color: colors.textDark,
        boxSizing: 'border-box',
      }}
    />
  );
}
