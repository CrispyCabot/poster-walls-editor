import { useState } from 'react';
import type { StartProjectProps } from './StartProjectProps.js';

export function StartProject({ onCreate, isPending, limitNote }: StartProjectProps) {
  const [name, setName] = useState('');

  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        const trimmed = name.trim();
        if (trimmed === '') return;
        onCreate(trimmed);
        setName('');
      }}
    >
      <h3>Start a project</h3>
      <div className="fields">
        <div className="field field--wide">
          <label htmlFor="project-name">Project name</label>
          <input id="project-name" value={name} placeholder="Living room" onChange={(e) => setName(e.target.value)} />
        </div>
        <button type="submit" className="btn--primary" disabled={isPending || limitNote !== null}>
          {isPending ? 'Creating' : 'Create project'}
        </button>
      </div>
      {limitNote !== null && <p className="muted">{limitNote}</p>}
    </form>
  );
}
