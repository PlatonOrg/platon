import { DiscoveryModule } from '@golevelup/nestjs-discovery'
import { HttpModule } from '@nestjs/axios'
import { Module } from '@nestjs/common'
import { FeatureCourseServerModule } from '@platon/feature/course/server'
import { FeatureResourceServerModule } from '@platon/feature/resource/server'
import { FeatureResultServerModule } from '@platon/feature/result/server'
import { FeaturePeerServerModule } from '@platon/feature/peer/server'
import { PlayerController } from './player.controller'
import { PlayerService } from './player.service'
import { NodeSandbox } from './sandboxes'
import { PythonSandbox } from './sandboxes/python/python-sandbox'
import { SandboxService } from './sandboxes/sandbox.service'
import { FeatureEmailModule } from '@platon/feature/email/server'
import { FeedbackController } from './feedback/feedback.controller'
import { PlayerLiveController } from './live/live.controller'
import { PlayerLiveService } from './live/live.service'
import { FeedbackService } from './feedback/feedback.service'
import { FeedbackEntity } from './feedback/feedback.entity'
import { TypeOrmModule } from '@nestjs/typeorm'
import { UserModule } from '@platon/core/server'

@Module({
  controllers: [PlayerController, FeedbackController, PlayerLiveController],
  imports: [
    HttpModule,
    DiscoveryModule,
    FeatureCourseServerModule,
    FeatureResultServerModule,
    FeatureResourceServerModule,
    FeaturePeerServerModule,
    FeatureEmailModule,
    UserModule,
    TypeOrmModule.forFeature([FeedbackEntity]),
  ],
  providers: [PlayerService, NodeSandbox, PythonSandbox, SandboxService, FeedbackService, PlayerLiveService],
  exports: [PlayerService, SandboxService],
})
export class FeaturePlayerServerModule {}
