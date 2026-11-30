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
import { PokjaService } from './pokja.service';

@Controller('pokja')
export class PokjaController {
  constructor(private readonly pokjaService: PokjaService) {}

  @Get()
  getPokja() {
    return this.pokjaService.findAll();
  }

  @Roles('SUPER_ADMIN')
  @Post()
  createPokja(@Body() body: { kode?: string; nama?: string; id?: string }) {
    return this.pokjaService.create(body);
  }

  @Roles('SUPER_ADMIN')
  @Patch(':id')
  updatePokja(
    @Param('id') id: string,
    @Body() body: { kode?: string; nama?: string },
  ) {
    return this.pokjaService.update(id, body);
  }

  @Roles('SUPER_ADMIN')
  @Delete(':id')
  deletePokja(@Param('id') id: string) {
    return this.pokjaService.delete(id);
  }
}
