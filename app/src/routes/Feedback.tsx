import { FEEDBACK_MESSAGE_MAX } from '@pwe/shared';
import { useState } from 'react';
import { useScreenView } from '../analytics.js';
import { useSendFeedback } from '../api/queries.js';

export function Feedback() {
  useScreenView('feedback');
  const send = useSendFeedback();
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');

  return (
    <main className="page prose">
      <h1>Send feedback</h1>
      <p>Ideas, problems or anything else about Poster Walls. It goes straight to the developer.</p>
      {send.isSuccess ? (
        <p className="notice" role="status">
          Thanks! Your message was sent. Any reply will come to {email}.
        </p>
      ) : (
        <form
          className="card fields"
          onSubmit={(e) => {
            e.preventDefault();
            send.mutate({ email, message });
          }}
        >
          <div className="field field--full">
            <label htmlFor="feedback-email">Your email, so you can get a reply</label>
            <input
              id="feedback-email"
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="field field--full">
            <label htmlFor="feedback-message">Your feedback</label>
            <textarea
              id="feedback-message"
              required
              rows={6}
              maxLength={FEEDBACK_MESSAGE_MAX}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>
          {send.isError && (
            <p className="notice notice--alert field--full" role="alert">
              {send.error.message}
            </p>
          )}
          <button type="submit" className="btn btn--primary" disabled={send.isPending}>
            {send.isPending ? 'Sending…' : 'Send'}
          </button>
        </form>
      )}
    </main>
  );
}
