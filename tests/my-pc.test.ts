import { modelById } from '@/data/models';
import { MY_PC_MODEL_ID, sshCommand, sshTarget } from '@/data/my-pc';
import { check, done } from './helpers';

check(modelById(MY_PC_MODEL_ID).cloud?.provider === 'mipc', 'el modelo de Mi PC existe');
check(sshTarget(' ana@192.168.1.5 ') === 'ana@192.168.1.5' && sshTarget('ana@equipo; rm -rf /') === null && sshTarget('equipo') === null, 'destino SSH');
check(sshCommand('a@b').includes('-L 8808:127.0.0.1:8808 a@b'), 'túnel');
done();
