import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common'
import * as fs from 'fs'
import { finalize, Observable } from 'rxjs'

/**
 * Removes the file multer stored on disk once the request is over, whatever its outcome: a route that
 * accepts the file moves it where it belongs, and every refusal (access, validation, failure) would
 * otherwise leave it behind.
 *
 * It goes after the `FileInterceptor`, which is the one that stores the file.
 */
@Injectable()
export class DiscardUploadInterceptor implements NestInterceptor {
  private readonly logger = new Logger(DiscardUploadInterceptor.name)

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const { file } = context.switchToHttp().getRequest<{ file?: { path?: string } }>()

    return next.handle().pipe(
      finalize(() => {
        if (!file?.path) return
        // In the background: the answer does not wait for it
        fs.promises.rm(file.path, { force: true }).catch((error) => {
          this.logger.error(`Failed to remove temporary upload: ${file.path}`, error)
        })
      })
    )
  }
}
