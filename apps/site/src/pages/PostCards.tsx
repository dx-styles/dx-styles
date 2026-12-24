import { Cover } from "../components/Cover";
import { Title } from "../components/Title";
import { formatDate } from "../format";
import { postCards } from "./PostCards.styles";

export interface PostSummary {
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly date: string;
}

export const PostCards = ({ posts }: { readonly posts: readonly PostSummary[] }): JSX.Element => {
  const classes = postCards();
  return (
    <div className={classes.root}>
      {posts.map((post) => (
        <article key={post.slug} className={classes.card}>
          <Cover slug={post.slug} width={360} height={200} />
          <h3 className={classes.title}>
            <a href={`/blog/${post.slug}/`}>
              <Title>{post.title}</Title>
            </a>
          </h3>
          <time className={classes.date} dateTime={post.date}>
            {formatDate(post.date)}
          </time>
          <p className={classes.body}>{post.description}</p>
        </article>
      ))}
    </div>
  );
};
