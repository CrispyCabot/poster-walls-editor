import { Link } from 'react-router';
import { GUIDES } from './guideList.js';

export function GuideLinks() {
  return (
    <ul>
      {GUIDES.map((guide) => (
        <li key={guide.path}>
          <Link to={guide.path}>{guide.title}</Link>: {guide.summary}
        </li>
      ))}
    </ul>
  );
}
