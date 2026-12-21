import { AccountAccess } from '../authorization/guards/terms.guard';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Headers,
  Ip,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { User } from '@prisma/client';
import { Request } from 'express';
import { AllowUnverified } from '../authorization/decorators/allow-unverified.decorator';
import { AcceptTermsDto, ChangePasswordDto, GuardianRequestDto, RegisterDeviceDto, SetAgeDto, UpdateMeDto, UpdatePreferencesDto } from './dto/users.dto';
import { UsersService } from './users.service';
import { ageStatus } from './age';

type AuthedRequest = Request & { user: User };

@ApiTags('Users')
@ApiBearerAuth()
@AccountAccess()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @AllowUnverified()
  @Get('me')
  @ApiOperation({ summary: 'Get the current user profile' })
  @ApiResponse({ status: 200, description: 'Current user profile' })
  async me(@Req() req: AuthedRequest) {
    const { passwordHash: _, ...safe } = req.user;
    // The client's QA 01.05: whether the account is an adult's, a minor's (approved or waiting), or of unknown age.
    return { ...safe, ageStatus: ageStatus(req.user) };
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update the current user profile' })
  @ApiResponse({ status: 200, description: 'Profile updated' })
  @ApiResponse({ status: 400, description: 'avatarUploadId is not owned by the current user' })
  updateMe(@Req() req: AuthedRequest, @Body() dto: UpdateMeDto) {
    return this.usersService.updateProfile(req.user.id, dto);
  }

  @Patch('me/password')
  @ApiOperation({ summary: 'Change the current user password' })
  @ApiResponse({ status: 200, description: 'Password changed; all sessions revoked' })
  @ApiResponse({ status: 401, description: 'Current password is incorrect' })
  @ApiResponse({ status: 400, description: 'New password does not meet the password policy' })
  changePassword(@Req() req: AuthedRequest, @Body() dto: ChangePasswordDto) {
    return this.usersService.changePassword(req.user, dto);
  }

  /** Where I stand with the terms (the client's QA 01.04, message 09.46). */
  @Get('me/terms-status')
  termsStatus(@Req() req: AuthedRequest) {
    return this.usersService.termsStatus(req.user);
  }

  /** I accept the terms in force (only that version). */
  @Post('me/terms/accept')
  acceptTerms(@Req() req: AuthedRequest, @Body() dto: AcceptTermsDto, @Ip() ip: string, @Headers('user-agent') userAgent?: string) {
    return this.usersService.acceptTerms(req.user, dto.version, { ip, userAgent });
  }

  /** The birth date of an account that has none (the client's QA 01.05), given once. */
  @Patch('me/age')
  setAge(@Req() req: AuthedRequest, @Body() dto: SetAgeDto) {
    return this.usersService.setAge(req.user, dto);
  }

  /** A minor asks the parent to approve a part of the app (USE, GALLERY or JEWELERS). */
  @Post('me/guardian/request')
  requestGuardian(@Req() req: AuthedRequest, @Body() dto: GuardianRequestDto) {
    return this.usersService.requestGuardian(req.user, dto.scope);
  }

  @Get('me/preferences')
  @ApiOperation({ summary: 'The current user notification, locale and size preferences (defaults when none are saved)' })
  preferences(@Req() req: AuthedRequest) {
    return this.usersService.preferences(req.user.id);
  }

  @Get('me/data')
  @ApiOperation({ summary: 'What is kept about the current user (QA 07.07): account, consents, preferences, counts' })
  myData(@Req() req: AuthedRequest) {
    return this.usersService.myData(req.user.id);
  }

  @Patch('me/preferences')
  @ApiOperation({ summary: 'Upsert the current user notification and locale preferences' })
  @ApiResponse({ status: 200, description: 'Preferences saved' })
  updatePreferences(@Req() req: AuthedRequest, @Body() dto: UpdatePreferencesDto) {
    return this.usersService.upsertPreferences(req.user.id, dto);
  }

  @AllowUnverified()
  @Delete('me')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft-delete (deactivate) the current account' })
  @ApiResponse({ status: 200, description: 'Account deactivated; all sessions revoked' })
  deleteMe(@Req() req: AuthedRequest) {
    return this.usersService.softDelete(req.user.id);
  }

  @Post('me/devices')
  @ApiOperation({ summary: 'Register or refresh a push notification device token' })
  @ApiResponse({ status: 201, description: 'Device token registered' })
  registerDevice(@Req() req: AuthedRequest, @Body() dto: RegisterDeviceDto) {
    return this.usersService.registerDevice(req.user.id, dto);
  }

  @Delete('me/devices/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke a registered device token' })
  @ApiResponse({ status: 200, description: 'Device token revoked' })
  @ApiResponse({ status: 404, description: 'Device not found' })
  removeDevice(@Req() req: AuthedRequest, @Param('id') id: string) {
    return this.usersService.removeDevice(req.user.id, id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get the public profile of a user (name, avatar, roles; never e-mail or status)' })
  @ApiResponse({ status: 200, description: 'Public user profile' })
  @ApiResponse({ status: 404, description: 'User not found' })
  findOne(@Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string) {
    return this.usersService.findPublic(id);
  }
}
