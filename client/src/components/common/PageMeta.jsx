import { useEffect } from 'react';

export default function PageMeta({ title, description }) {
  useEffect(() => {
    const prevTitle = document.title;
    if (title) {
      document.title = `${title} | HireFlow`;
    }
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.setAttribute('name', 'description');
      document.head.appendChild(metaDesc);
    }
    const prevDesc = metaDesc.getAttribute('content');
    if (description) {
      metaDesc.setAttribute('content', description);
    }
    return () => {
      document.title = prevTitle;
      if (prevDesc !== null) metaDesc.setAttribute('content', prevDesc);
    };
  }, [title, description]);

  return null;
}
