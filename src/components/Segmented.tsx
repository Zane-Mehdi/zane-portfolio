interface Props {
  label: string;
  options: string[];
  value: number;
  onChange: (index: number) => void;
  onDark?: boolean;
}

/** A small radio group with a thumb that slides to the chosen option. */
export function Segmented({ label, options, value, onChange, onDark }: Props) {
  const name = `${label}-${options.join('-')}`;
  return (
    <fieldset className={onDark ? 'segmented segmented--dark' : 'segmented'}>
      <legend>{label}</legend>
      <div className="segmented__track">
        {options.map((option, i) => (
          <label key={option} data-on={i === value || undefined}>
            <input type="radio" name={name} checked={i === value} onChange={() => onChange(i)} />
            <span>{option}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
