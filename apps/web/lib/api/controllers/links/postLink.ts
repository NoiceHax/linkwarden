import { prisma } from "@linkwarden/prisma";
import fetchTitleAndHeaders from "@/lib/shared/fetchTitleAndHeaders";
import { createFolder } from "@linkwarden/filesystem";
import setCollection from "../../setCollection";
import {
  PostLinkSchema,
  PostLinkSchemaType,
} from "@linkwarden/lib/schemaValidation";
import { hasPassedLimit } from "@linkwarden/lib/verifyCapacity";
import { isUrlSafeForServerSideFetch } from "@linkwarden/lib/ssrf";
import { normalizeUrlForDuplicateCheck } from "@linkwarden/lib/normalizeUrl";

export default async function postLink(
  body: PostLinkSchemaType,
  userId: number
) {
  const dataValidation = PostLinkSchema.safeParse(body);

  if (!dataValidation.success) {
    return {
      response: `Error: ${
        dataValidation.error.issues[0].message
      } [${dataValidation.error.issues[0].path.join(", ")}]`,
      status: 400,
    };
  }

  const link = dataValidation.data;
  const shouldPreserveUrl = link.url
    ? await isUrlSafeForServerSideFetch(link.url)
    : false;

  const linkCollection = await setCollection({
    userId,
    collectionId: link.collection?.id,
    collectionName: link.collection?.name,
  });

  if (!linkCollection)
    return { response: "Collection is not accessible.", status: 400 };

  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
  });

  if (user?.preventDuplicateLinks && link.url) {
    const POSTGRES_IS_ENABLED =
      process.env.DATABASE_URL?.startsWith("postgresql");

    const url = link.url.trim().replace(/\/+$/, ""); // trim and remove trailing slashes from the URL
    const hasWwwPrefix = url.includes(`://www.`);
    const urlWithoutWww = hasWwwPrefix ? url.replace(`://www.`, "://") : url;
    const urlWithWww = hasWwwPrefix ? url : url.replace("://", `://www.`);

    // Cheap pre-filter, it ignores casing so hosts like Example.com are picked
    // up as well. Paths are case sensitive though, so the rows it returns are
    // compared again below.
    const candidates = await prisma.link.findMany({
      where: {
        OR: [urlWithWww, urlWithoutWww].flatMap((variant) =>
          [variant, `${variant}/`].map((value) => ({
            url: {
              equals: value,
              mode: POSTGRES_IS_ENABLED ? ("insensitive" as const) : undefined,
            },
          }))
        ),
        collection: {
          ownerId: userId,
        },
      },
      select: { url: true },
    });

    const normalizedUrl = normalizeUrlForDuplicateCheck(link.url);
    const existingLink = candidates.some(
      (candidate) =>
        candidate.url &&
        normalizeUrlForDuplicateCheck(candidate.url) === normalizedUrl
    );

    if (existingLink)
      return {
        response: "Link already exists",
        status: 409,
      };
  }

  const hasTooManyLinks = await hasPassedLimit(userId, 1);

  if (hasTooManyLinks) {
    return {
      response: `Your subscription has reached the maximum number of links allowed.`,
      status: 400,
    };
  }

  const { title = "", headers = new Headers() } =
    link.url && shouldPreserveUrl ? await fetchTitleAndHeaders(link.url) : {};

  const name =
    link.name && link.name !== ""
      ? link.name
      : link.url
        ? shouldPreserveUrl && title
          ? title
          : link.url
        : "";

  const contentType = headers?.get("content-type");
  let linkType = "url";
  let imageExtension = "png";

  if (!link.url) linkType = link.type || "url";
  else if (contentType === "application/pdf") linkType = "pdf";
  else if (contentType?.startsWith("image")) {
    linkType = "image";
    if (contentType === "image/jpeg") imageExtension = "jpeg";
    else if (contentType === "image/png") imageExtension = "png";
  }

  if (!link.tags) link.tags = [];

  const newLink = await prisma.link.create({
    data: {
      url: link.url?.trim() || null,
      name,
      description: link.description,
      type: linkType,
      createdBy: {
        connect: {
          id: userId,
        },
      },
      collection: {
        connect: {
          id: linkCollection.id,
        },
      },
      tags: {
        connectOrCreate: link.tags?.map((tag) => ({
          where: {
            name_ownerId: {
              name: tag.name.trim(),
              ownerId: linkCollection.ownerId,
            },
          },
          create: {
            name: tag.name.trim(),
            owner: {
              connect: {
                id: linkCollection.ownerId,
              },
            },
          },
        })),
      },
      ...(!shouldPreserveUrl && link.url
        ? {
            lastPreserved: new Date().toISOString(),
            readable: "unavailable",
            image: "unavailable",
            monolith: "unavailable",
            pdf: "unavailable",
            preview: "unavailable",
            indexVersion: null,
          }
        : {}),
    },
    include: { tags: true, collection: true },
  });

  await prisma.link.update({
    where: { id: newLink.id },
    data: {
      image: link.image
        ? `archives/${newLink.collectionId}/${newLink.id}.${
            link.image === "png" ? "png" : "jpeg"
          }`
        : undefined,
    },
  });

  createFolder({ filePath: `archives/${newLink.collectionId}` });

  return { response: newLink, status: 200 };
}
