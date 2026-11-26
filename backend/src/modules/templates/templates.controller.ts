import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { Roles } from '../auth/auth.guard';
import { TemplatesService } from './templates.service';

@Controller('templates')
export class TemplatesController {
  constructor(private readonly templatesService: TemplatesService) {}

  @Get()
  getTemplates() {
    return this.templatesService.findAll();
  }

  @Get(':id')
  getTemplateById(@Param('id') id: string) {
    return this.templatesService.findOne(id);
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'APPROVAL')
  @Post()
  createTemplate(@Body() body: Record<string, unknown>) {
    return this.templatesService.create(body);
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'APPROVAL')
  @Patch(':id')
  updateTemplate(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.templatesService.update(id, body);
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'APPROVAL')
  @Delete(':id')
  deleteTemplate(@Param('id') id: string) {
    return this.templatesService.delete(id);
  }
}
