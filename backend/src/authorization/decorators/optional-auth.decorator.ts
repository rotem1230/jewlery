import { SetMetadata } from '@nestjs/common';

export const OPTIONAL_AUTH_KEY = 'optionalAuth';

/** Open to anyone; a valid access token makes the user known (req.user), an invalid one is ignored. */
export const OptionalAuth = () => SetMetadata(OPTIONAL_AUTH_KEY, true);
