import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import allChannels, { availableChannels } from '../channels';
import Icon from '../components/Icon';
import { ErrorText, Notice, StatusTag } from '../components/ui';
import { fromInput, toInput } from '../posts';

const MAX_IMAGES = 4;
const MAX_FILE_MB = 200; // keep in sync with server/posts.js
const INSTAGRAM_CAPTION_MAX = 2200; // keep in sync with server/posts.js
const ACCEPT = 'image/jpeg,image/png,image/webp,video/mp4,video/quicktime';

// Some browsers leave the type empty, so fall back to the file name
const typeOf = (file) => (file.type || (/\.(mp4|m4v|mov)$/i.test(file.name) ? 'video/' : 'image/')).split('/')[0];

const checkFiles = (files) => {
  if (files.some((file) => file.size > MAX_FILE_MB * 1024 * 1024)) return `Files can be up to ${MAX_FILE_MB} MB`;
  const hasVideo = files.some((file) => typeOf(file) === 'video');
  if (files.length > MAX_IMAGES || (hasVideo && files.length > 1)) {
    return `Add up to ${MAX_IMAGES} images or one video`;
  }
  return '';
};

function PostEditor() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const date = params.get('date');

  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [channels, setChannels] = useState([]);
  const [caption, setCaption] = useState('');
  const [channelCaptions, setChannelCaptions] = useState({});
  const [files, setFiles] = useState([]);
  const [removeMedia, setRemoveMedia] = useState(false);
  const [when, setWhen] = useState(/^\d{4}-\d{2}-\d{2}$/.test(date || '') ? `${date}T18:00` : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    if (!id) return undefined;
    let current = true;
    api('GET', `/posts/${id}`).then(({ post: found }) => {
      if (!current) return;
      setPost(found);
      setChannels(found.channels);
      setCaption(found.caption);
      setChannelCaptions(found.channelCaptions);
      setWhen(toInput(found.scheduledAt, user.timezone));
    }).catch((err) => {
      if (current) setError(err.message);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [id, user.timezone]);

  const previews = useMemo(() => files.map((file) => ({
    url: URL.createObjectURL(file),
    type: typeOf(file),
    name: file.name,
  })), [files]);
  useEffect(() => () => previews.forEach(({ url }) => URL.revokeObjectURL(url)), [previews]);

  const saved = post && !removeMedia ? post.media : [];
  const media = previews.length ? previews : saved;

  const chooseFiles = (event) => {
    const chosen = Array.from(event.target.files);
    // Lets the same file be chosen again after it is removed
    event.target.value = '';
    if (!chosen.length) return;
    const problem = checkFiles(chosen);
    setError(problem);
    if (!problem) setFiles(chosen);
  };

  const clearMedia = () => {
    setFiles([]);
    setRemoveMedia(true);
  };

  const toggleChannel = (channel) => setChannels((current) => (
    current.includes(channel) ? current.filter((item) => item !== channel) : [...current, channel]
  ));

  const save = async (status) => {
    setBusy(status);
    setError('');
    const form = new FormData();
    form.append('status', status);
    form.append('caption', caption);
    form.append('channels', JSON.stringify(channels));
    form.append('channelCaptions', JSON.stringify(channelCaptions));
    form.append('scheduledAt', fromInput(when, user.timezone));
    if (removeMedia) form.append('removeMedia', 'true');
    files.forEach((file) => form.append('media', file));
    try {
      await api(id ? 'PATCH' : 'POST', id ? `/posts/${id}` : '/posts', form);
      navigate(status === 'planned' ? '/calendar' : '/posts');
    } catch (err) {
      setError(err.message);
      setBusy('');
    }
  };

  const results = post ? post.results.filter(({ state, error: problem }) => state !== 'waiting' || problem) : [];
  const sent = results.filter(({ state }) => state === 'published').map(({ channel }) => channel);

  const remove = async () => {
    const question = sent.length
      ? 'Remove this post from the app? It stays on the channels where it was published.'
      : 'Delete this post? This can\'t be undone.';
    if (!window.confirm(question)) return;
    setBusy('delete');
    setError('');
    try {
      await api('DELETE', `/posts/${id}`);
      navigate('/posts');
    } catch (err) {
      setError(err.message);
      setBusy('');
    }
  };

  if (loading) return <p className="muted" role="status">Loading post...</p>;
  if (id && !post) return <ErrorText>{error}</ErrorText>;

  const locked = Boolean(post) && ['published', 'publishing'].includes(post.status);

  return (
    <>
      <header className="page-head">
        <h1>{locked ? 'Post' : (id && 'Edit post') || 'Create post'}</h1>
        {post && <StatusTag post={post} />}
      </header>
      {!locked && channels.length > 0 && <Notice ids={channels.filter((channel) => !sent.includes(channel))} />}
      {results.length > 0 && (
        <ul className="card stack plain" aria-label="Results">
          {results.map(({ channel, state, error: problem, url }) => (
            <li key={channel}>
              <strong>{allChannels.find((item) => item.id === channel).name}: </strong>
              {state === 'published' && <span className="success">Published </span>}
              {state === 'published' && url && <a href={url} target="_blank" rel="noreferrer" className="with-icon">View post<Icon name="external" /></a>}
              {state === 'waiting' && `Trying again soon. ${problem}`}
              {state === 'sending' && 'Sending...'}
              {state === 'failed' && <span className="danger">{problem}</span>}
            </li>
          ))}
        </ul>
      )}
      <form
        className="card form"
        onSubmit={(event) => {
          event.preventDefault();
          save('planned');
        }}
      >
        <fieldset className="form-body" disabled={locked}>
        <fieldset>
          <legend>Channels</legend>
          <div className="chips">
            {availableChannels.map(({ id: channel, name }) => (
              <button
                key={channel}
                type="button"
                className="chip"
                aria-pressed={channels.includes(channel)}
                disabled={sent.includes(channel)}
                onClick={() => toggleChannel(channel)}
              >
                <Icon name={channels.includes(channel) ? 'check' : channel} />
                {name}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="field">
          <span className="label">Images or video</span>
          {media.length > 0 && (
            <div className="media-grid">
              {media.map(({ url, type, name }) => (
                type === 'video'
                  ? <video key={url} src={url} controls aria-label={name} />
                  : <img key={url} src={url} alt={name} />
              ))}
            </div>
          )}
          <input
            id="media"
            type="file"
            className="visually-hidden"
            accept={ACCEPT}
            multiple
            onChange={chooseFiles}
            aria-describedby="media-hint"
          />
          {!locked && (
            <label htmlFor="media" className="button button-quiet">
              <Icon name="image" />
              {media.length > 0 ? 'Replace images or video' : 'Choose images or video'}
            </label>
          )}
          <small id="media-hint" className="muted">
            Up to {MAX_IMAGES} images or one video, {MAX_FILE_MB} MB each
          </small>
          {media.length > 0 && !locked && (
            <button type="button" className="link" onClick={clearMedia}><Icon name="trash" />Remove media</button>
          )}
        </div>

        <div className="field">
          <label htmlFor="caption">Caption</label>
          <textarea id="caption" rows="5" value={caption} onChange={(e) => setCaption(e.target.value)} />
        </div>

        {channels.length > 0 && (
          <details>
            <summary>Use a different caption for a channel</summary>
            {availableChannels.filter(({ id: channel }) => channels.includes(channel)).map(({ id: channel, name }) => (
              <div key={channel} className="field">
                <label htmlFor={`caption-${channel}`}>{name} caption</label>
                <textarea
                  id={`caption-${channel}`}
                  rows="3"
                  value={channelCaptions[channel] || ''}
                  placeholder="Leave empty to use the main caption"
                  onChange={(e) => setChannelCaptions({ ...channelCaptions, [channel]: e.target.value })}
                />
              </div>
            ))}
          </details>
        )}
        {channels.includes('instagram') && (
          <small className="muted">
            Instagram caption: {(channelCaptions.instagram || caption).length} of {INSTAGRAM_CAPTION_MAX} characters
          </small>
        )}

        <div className="field">
          <label htmlFor="when">Date and time</label>
          <input id="when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          <small className="muted">Time zone: {user.timezone}</small>
        </div>
        </fieldset>

        <ErrorText>{error}</ErrorText>
        <div className="actions">
          {!locked && (
            <>
              <button type="submit" className="button" disabled={Boolean(busy)}>
                <Icon name="calendar" />
                {busy === 'planned' ? 'Saving...' : 'Add to calendar'}
              </button>
              <button type="button" className="button button-quiet" disabled={Boolean(busy)} onClick={() => save('draft')}>
                <Icon name="edit" />
                {busy === 'draft' ? 'Saving...' : 'Save as draft'}
              </button>
            </>
          )}
          {id && post.status !== 'publishing' && (
            <button type="button" className="link danger" disabled={Boolean(busy)} onClick={remove}>
              <Icon name="trash" />Delete post
            </button>
          )}
        </div>
      </form>
    </>
  );
}

export default PostEditor;
