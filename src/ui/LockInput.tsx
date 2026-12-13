import { useId, useState, type DragEvent } from 'react';

interface Props {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
}

export function LockInput({ label, hint, value, onChange }: Props) {
  const id = useId();
  const [over, setOver] = useState(false);

  const read = async (file: File | undefined) => {
    if (file) onChange(await file.text());
  };
  const drag = (event: DragEvent) => {
    event.preventDefault();
    setOver(true);
  };
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    void read(event.dataTransfer.files[0]);
  };

  return (
    <div className={over ? 'sheet over' : 'sheet'} onDragOver={drag} onDragLeave={() => setOver(false)} onDrop={drop}>
      <div className="sheet-head">
        <label htmlFor={id}>{label}</label>
        <label className="file">
          Open file
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              void read(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      <p className="hint">{hint}</p>
      <textarea id={id} value={value} spellCheck={false} placeholder="Paste or drop package-lock.json" onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
